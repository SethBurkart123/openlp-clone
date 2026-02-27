import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app";
import { closeDatabaseConnection } from "../src/db/client";
import { initializeDatabase } from "../src/db/migrate";
import { createImagesStore } from "../src/plugins/images-store";
import { createServiceStore } from "../src/services/store";
import { createThemeStore } from "../src/themes/store";

interface TestArtifact {
  dir: string;
  close: () => void;
}

const artifacts: TestArtifact[] = [];

const createPluginApiApp = async () => {
  const dir = mkdtempSync(join(tmpdir(), "wp-images-plugin-api-"));
  const dbPath = join(dir, "app.sqlite");
  const mediaRootDirectory = join(dir, "media");
  const imagesMediaDirectory = join(mediaRootDirectory, "images");

  const connection = initializeDatabase(dbPath);
  const themeStore = createThemeStore(connection.db);
  await themeStore.ensureDefaultTheme();

  const serviceStore = createServiceStore(connection.db);
  const imagesStore = createImagesStore(connection.db);

  const { app, loadDefaultPlugins } = createApp({
    themeStore,
    serviceStore,
    imagesStore,
    mediaRootDirectory,
    imagesMediaDirectory
  });

  await loadDefaultPlugins();

  artifacts.push({
    dir,
    close: () => closeDatabaseConnection(connection)
  });

  return { app };
};

beforeEach(() => {
  artifacts.length = 0;
});

afterEach(() => {
  for (const artifact of artifacts.splice(0, artifacts.length)) {
    artifact.close();
    rmSync(artifact.dir, { recursive: true, force: true });
  }
});

describe("plugins listing", () => {
  test("GET /api/plugins includes images plugin metadata", async () => {
    const { app } = await createPluginApiApp();

    const response = await app.request("/api/plugins");
    expect(response.status).toBe(200);

    const payload = (await response.json()) as {
      plugins: Array<{ id: string; label: string }>;
    };

    const images = payload.plugins.find((plugin) => plugin.id === "images");

    expect(images).toBeDefined();
    expect(images?.label).toBe("Images");
  });
});
