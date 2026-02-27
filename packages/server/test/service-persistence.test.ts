import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { Plugin } from "@worship-presenter/core";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app";
import { closeDatabaseConnection } from "../src/db/client";
import { initializeDatabase } from "../src/db/migrate";
import { createCustomSlidesStore } from "../src/plugins/custom-slides-store";
import { createSongsStore } from "../src/plugins/songs-store";
import { PluginManager } from "../src/plugin-manager";
import { createServiceStore } from "../src/services/store";
import { createThemeEngine, createThemeStore } from "../src/themes/store";

interface TestArtifact {
  dir: string;
  close: () => void;
}

const testArtifacts: TestArtifact[] = [];

interface PersistenceTestOptions {
  registerResolverPlugins?: boolean;
}

const createPersistenceApp = async (options: PersistenceTestOptions = {}) => {
  const dir = mkdtempSync(join(tmpdir(), "wp-service-persistence-"));
  const dbPath = join(dir, "app.sqlite");
  const servicesDirectory = join(dir, "services");

  const connection = initializeDatabase(dbPath);
  const themeStore = createThemeStore(connection.db);
  await themeStore.ensureDefaultTheme();
  const serviceStore = createServiceStore(connection.db);
  const customSlidesStore = createCustomSlidesStore(connection.db);
  const songsStore = createSongsStore(connection.db);

  const pluginManager = new PluginManager({
    db: connection.db,
    themeEngine: createThemeEngine(themeStore)
  });

  if (options.registerResolverPlugins !== false) {
    const resolverPlugin: Plugin = {
      name: "test-persistence-resolvers",
      version: "1.0.0",
      initialize(context) {
        context.registerSlideResolver("images", async (request) => {
          if (request.contentId === "image-missing") {
            return [];
          }

          return [
            {
              id: `images:${request.contentId}:0`,
              title: `Image ${request.contentId}`,
              text: `Image ${request.contentId}`,
              content: {
                title: `Image ${request.contentId}`,
                kind: "image"
              }
            }
          ];
        });
      },
      destroy() {
        // no-op for tests
      }
    };

    await pluginManager.registerPlugin(resolverPlugin);
  }

  const { app, loadDefaultPlugins } = createApp({
    themeStore,
    serviceStore,
    customSlidesStore,
    songsStore,
    pluginManager,
    servicesDirectory
  });

  await loadDefaultPlugins();

  testArtifacts.push({
    dir,
    close: () => closeDatabaseConnection(connection)
  });

  return {
    app,
    servicesDirectory
  };
};

beforeEach(() => {
  testArtifacts.length = 0;
});

afterEach(() => {
  for (const artifact of testArtifacts.splice(0, testArtifacts.length)) {
    artifact.close();
    rmSync(artifact.dir, { recursive: true, force: true });
  }
});

const seedMixedService = async (app: ReturnType<typeof createApp>["app"]) => {
  const customSlidesResponse = await app.request("/api/plugins/custom-slides", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "Call to Worship",
      slides: [{ text: "Welcome" }, { text: "Please stand" }]
    })
  });

  const customSlides = (await customSlidesResponse.json()) as { id: string };

  const songResponse = await app.request("/api/plugins/songs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "Amazing Grace",
      author: "John Newton",
      sections: [
        { type: "verse", label: "Verse 1", lyrics: "Amazing grace how sweet the sound", order: 0 },
        { type: "chorus", label: "Chorus", lyrics: "My chains are gone", order: 1 }
      ]
    })
  });

  const song = (await songResponse.json()) as { id: string };

  const createServiceResponse = await app.request("/api/services", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Sunday Service" })
  });

  const service = (await createServiceResponse.json()) as { id: string };

  const firstItemResponse = await app.request(`/api/services/${service.id}/items`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      pluginType: "songs",
      contentId: song.id,
      themeId: "1"
    })
  });

  const firstItem = (await firstItemResponse.json()) as { id: string };

  await app.request(`/api/services/${service.id}/items`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      pluginType: "custom-slides",
      contentId: customSlides.id,
      themeId: null
    })
  });

  return {
    serviceId: service.id,
    customSlidesId: customSlides.id,
    songId: song.id,
    firstItemId: firstItem.id
  };
};

describe("service persistence routes", () => {
  test("POST /api/services/:id/save writes ordered mixed content with metadata", async () => {
    const { app, servicesDirectory } = await createPersistenceApp();
    const seeded = await seedMixedService(app);

    const saveResponse = await app.request(`/api/services/${seeded.serviceId}/save`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileName: "mixed-roundtrip" })
    });

    expect(saveResponse.status).toBe(200);

    const body = (await saveResponse.json()) as {
      fileName: string;
      itemCount: number;
      warningCount: number;
      preview: {
        items: Array<{ pluginType: string; contentId: string; themeId: string | null }>;
      };
    };

    expect(body.fileName).toBe("mixed-roundtrip.json");
    expect(body.itemCount).toBe(2);
    expect(body.warningCount).toBe(0);
    expect(body.preview.items[0]).toMatchObject({ pluginType: "songs", contentId: seeded.songId, themeId: "1" });
    expect(body.preview.items[1]).toMatchObject({ pluginType: "custom-slides", contentId: seeded.customSlidesId, themeId: null });

    const filePath = join(servicesDirectory, body.fileName);
    expect(existsSync(filePath)).toBe(true);

    const persisted = JSON.parse(readFileSync(filePath, "utf8")) as {
      source: { name: string };
      items: Array<{ pluginType: string; contentId: string; themeId: string | null; metadata: unknown }>;
    };

    expect(persisted.source.name).toBe("Sunday Service");
    expect(persisted.items).toHaveLength(2);
    expect(persisted.items[0]).toMatchObject({ pluginType: "songs", contentId: seeded.songId, themeId: "1" });
    expect(persisted.items[1]).toMatchObject({ pluginType: "custom-slides", contentId: seeded.customSlidesId, themeId: null });

    const songMetadata = persisted.items[0]?.metadata as { sectionCount?: number };
    const customMetadata = persisted.items[1]?.metadata as { slideCount?: number };

    expect(songMetadata?.sectionCount).toBe(2);
    expect(customMetadata?.slideCount).toBe(2);
  });

  test("GET /api/services/saved lists saved files", async () => {
    const { app } = await createPersistenceApp();
    const seeded = await seedMixedService(app);

    await app.request(`/api/services/${seeded.serviceId}/save`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileName: "first-service" })
    });

    await app.request(`/api/services/${seeded.serviceId}/save`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileName: "second-service" })
    });

    const listResponse = await app.request("/api/services/saved");
    expect(listResponse.status).toBe(200);

    const listBody = (await listResponse.json()) as {
      files: Array<{ fileName: string; serviceName: string; itemCount: number }>;
    };

    expect(listBody.files.length).toBeGreaterThanOrEqual(2);
    expect(listBody.files.some((file) => file.fileName === "first-service.json")).toBe(true);
    expect(listBody.files.some((file) => file.fileName === "second-service.json")).toBe(true);
    expect(listBody.files.every((file) => file.serviceName === "Sunday Service")).toBe(true);
  });

  test("POST /api/services/load dryRun returns preview", async () => {
    const { app } = await createPersistenceApp();
    const seeded = await seedMixedService(app);

    await app.request(`/api/services/${seeded.serviceId}/save`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileName: "preview-service" })
    });

    const loadPreviewResponse = await app.request("/api/services/load", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileName: "preview-service.json", dryRun: true })
    });

    expect(loadPreviewResponse.status).toBe(200);

    const preview = (await loadPreviewResponse.json()) as {
      dryRun: boolean;
      preview: {
        serviceName: string;
        itemCount: number;
        warningCount: number;
        items: Array<{ pluginType: string; contentId: string; hasWarning: boolean }>;
      };
    };

    expect(preview.dryRun).toBe(true);
    expect(preview.preview.serviceName).toBe("Sunday Service");
    expect(preview.preview.itemCount).toBe(2);
    expect(preview.preview.warningCount).toBe(0);
    expect(preview.preview.items.map((item) => item.pluginType)).toEqual(["songs", "custom-slides"]);
    expect(preview.preview.items.every((item) => item.hasWarning === false)).toBe(true);
  });

  test("POST /api/services/load treats plugin types without resolvers as pass-through references", async () => {
    const { app } = await createPersistenceApp({ registerResolverPlugins: false });
    const seeded = await seedMixedService(app);

    await app.request(`/api/services/${seeded.serviceId}/items`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pluginType: "media",
        contentId: "media-clip-001",
        themeId: null
      })
    });

    await app.request(`/api/services/${seeded.serviceId}/save`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileName: "pass-through-unresolvable" })
    });

    const previewResponse = await app.request("/api/services/load", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileName: "pass-through-unresolvable.json", dryRun: true })
    });

    expect(previewResponse.status).toBe(200);

    const previewBody = (await previewResponse.json()) as {
      preview: {
        warningCount: number;
        items: Array<{
          pluginType: string;
          contentId: string;
          hasWarning: boolean;
          warnings: string[];
        }>;
      };
    };

    const mediaItem = previewBody.preview.items.find((item) => item.pluginType === "media");

    expect(mediaItem).toBeDefined();
    expect(mediaItem?.contentId).toBe("media-clip-001");
    expect(mediaItem?.hasWarning).toBe(false);
    expect(mediaItem?.warnings).toEqual([]);
    expect(previewBody.preview.warningCount).toBe(0);
  });

  test("POST /api/services/load marks missing content only when a resolver exists", async () => {
    const { app } = await createPersistenceApp();
    const seeded = await seedMixedService(app);

    await app.request(`/api/services/${seeded.serviceId}/items`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pluginType: "images",
        contentId: "image-missing",
        themeId: null
      })
    });

    await app.request(`/api/services/${seeded.serviceId}/save`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileName: "missing-resolver-content" })
    });

    const previewResponse = await app.request("/api/services/load", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileName: "missing-resolver-content.json", dryRun: true })
    });

    expect(previewResponse.status).toBe(200);

    const previewBody = (await previewResponse.json()) as {
      preview: {
        warningCount: number;
        items: Array<{
          pluginType: string;
          contentId: string;
          hasWarning: boolean;
          warnings: string[];
        }>;
      };
    };

    const imageItem = previewBody.preview.items.find((item) => item.pluginType === "images");

    expect(imageItem).toBeDefined();
    expect(imageItem?.contentId).toBe("image-missing");
    expect(imageItem?.hasWarning).toBe(true);
    expect(imageItem?.warnings).toContain("missing-content");
    expect(previewBody.preview.warningCount).toBe(1);
  });

  test("POST /api/services/load creates a new service preserving order and theme assignments", async () => {
    const { app } = await createPersistenceApp();
    const seeded = await seedMixedService(app);

    await app.request(`/api/services/${seeded.serviceId}/save`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileName: "roundtrip-service" })
    });

    const loadResponse = await app.request("/api/services/load", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileName: "roundtrip-service.json" })
    });

    expect(loadResponse.status).toBe(200);

    const loadBody = (await loadResponse.json()) as {
      service: { id: string; items: Array<{ pluginType: string; contentId: string; themeId: string | null }> };
    };

    expect(loadBody.service.items).toHaveLength(2);
    expect(loadBody.service.items[0]).toMatchObject({ pluginType: "songs", contentId: seeded.songId, themeId: "1" });
    expect(loadBody.service.items[1]).toMatchObject({ pluginType: "custom-slides", contentId: seeded.customSlidesId, themeId: null });

    const loadedServiceResponse = await app.request(`/api/services/${loadBody.service.id}`);
    expect(loadedServiceResponse.status).toBe(200);

    const loadedService = (await loadedServiceResponse.json()) as {
      items: Array<{ order: number; pluginType: string; contentId: string; themeId: string | null }>;
    };

    expect(loadedService.items).toHaveLength(2);
    expect(loadedService.items[0]).toMatchObject({ order: 0, pluginType: "songs", contentId: seeded.songId, themeId: "1" });
    expect(loadedService.items[1]).toMatchObject({ order: 1, pluginType: "custom-slides", contentId: seeded.customSlidesId, themeId: null });
  });

  test("service persistence routes validate file names", async () => {
    const { app } = await createPersistenceApp();
    const seeded = await seedMixedService(app);

    const invalidSaveResponse = await app.request(`/api/services/${seeded.serviceId}/save`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileName: "../evil" })
    });

    expect(invalidSaveResponse.status).toBe(400);

    const invalidLoadResponse = await app.request("/api/services/load", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ fileName: "../evil.json" })
    });

    expect(invalidLoadResponse.status).toBe(400);
  });
});
