import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app";
import { closeDatabaseConnection } from "../src/db/client";
import { initializeDatabase } from "../src/db/migrate";
import { createCustomSlidesStore } from "../src/plugins/custom-slides-store";
import { createServiceStore } from "../src/services/store";
import { createThemeStore } from "../src/themes/store";

interface TestArtifact {
  dir: string;
  close: () => void;
}

interface CustomSlidesTestContext {
  app: ReturnType<typeof createApp>["app"];
  queryOne: <T>(sqlStatement: string, setId: string) => T | null;
}

const artifacts: TestArtifact[] = [];

const createCustomSlidesTestContext = async (): Promise<CustomSlidesTestContext> => {
  const dir = mkdtempSync(join(tmpdir(), "wp-custom-slides-api-"));
  const dbPath = join(dir, "app.sqlite");

  const connection = initializeDatabase(dbPath);
  const themeStore = createThemeStore(connection.db);
  await themeStore.ensureDefaultTheme();

  const serviceStore = createServiceStore(connection.db);
  const customSlidesStore = createCustomSlidesStore(connection.db);

  const { app } = createApp({
    themeStore,
    serviceStore,
    customSlidesStore
  });

  artifacts.push({
    dir,
    close: () => closeDatabaseConnection(connection)
  });

  return {
    app,
    queryOne: <T>(sqlStatement: string, setId: string) => {
      const query = connection.sqlite.query(sqlStatement);
      return (query.get(setId) as T | null) ?? null;
    }
  };
};

const createCustomSlidesApp = async () => {
  const context = await createCustomSlidesTestContext();
  return context.app;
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

describe("custom slides plugin routes", () => {
  test("POST /api/plugins/custom-slides creates a slide set", async () => {
    const app = await createCustomSlidesApp();

    const response = await app.request("/api/plugins/custom-slides", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Welcome Set",
        slides: [{ text: "Welcome" }, { text: "Announcements" }]
      })
    });

    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      id: string;
      title: string;
      slides: Array<{ text: string; order: number; id: string; setId: string }>;
    };

    expect(body.title).toBe("Welcome Set");
    expect(body.id).toBeTruthy();
    expect(body.slides).toHaveLength(2);
    expect(body.slides[0]).toMatchObject({ text: "Welcome", order: 0 });
    expect(body.slides[1]).toMatchObject({ text: "Announcements", order: 1 });
  });

  test("GET /api/plugins/custom-slides returns created slide sets", async () => {
    const app = await createCustomSlidesApp();

    await app.request("/api/plugins/custom-slides", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Set A",
        slides: [{ text: "Line 1" }, { text: "Line 2" }, { text: "Line 3" }]
      })
    });

    const response = await app.request("/api/plugins/custom-slides");

    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      slideSets: Array<{ id: string; title: string; slideCount: number }>;
    };

    expect(body.slideSets).toHaveLength(1);
    expect(body.slideSets[0]).toMatchObject({
      title: "Set A",
      slideCount: 3
    });
  });

  test("GET /api/plugins/custom-slides/:id returns set with ordered slides", async () => {
    const app = await createCustomSlidesApp();

    const created = (await (
      await app.request("/api/plugins/custom-slides", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "Order Test",
          slides: [{ text: "First" }, { text: "Second" }]
        })
      })
    ).json()) as { id: string };

    const response = await app.request(`/api/plugins/custom-slides/${created.id}`);
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      id: string;
      slides: Array<{ id: string; setId: string; text: string; order: number }>;
    };

    expect(body.id).toBe(created.id);
    expect(body.slides).toEqual([
      { id: expect.any(String), setId: created.id, text: "First", order: 0 },
      { id: expect.any(String), setId: created.id, text: "Second", order: 1 }
    ]);
  });

  test("PUT /api/plugins/custom-slides/:id updates title and slides", async () => {
    const app = await createCustomSlidesApp();

    const created = (await (
      await app.request("/api/plugins/custom-slides", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "Original",
          slides: [{ text: "One" }, { text: "Two" }]
        })
      })
    ).json()) as { id: string };

    const response = await app.request(`/api/plugins/custom-slides/${created.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Updated",
        slides: [{ text: "Updated one" }, { text: "Updated two" }, { text: "Updated three" }]
      })
    });

    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      title: string;
      slides: Array<{ text: string; order: number }>;
    };

    expect(body.title).toBe("Updated");
    expect(body.slides).toHaveLength(3);
    expect(body.slides[2]).toMatchObject({ text: "Updated three", order: 2 });
  });

  test("DELETE /api/plugins/custom-slides/:id removes set", async () => {
    const app = await createCustomSlidesApp();

    const created = (await (
      await app.request("/api/plugins/custom-slides", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "To Delete",
          slides: [{ text: "Delete me" }]
        })
      })
    ).json()) as { id: string };

    const deleteResponse = await app.request(`/api/plugins/custom-slides/${created.id}`, {
      method: "DELETE"
    });

    expect(deleteResponse.status).toBe(200);

    const listResponse = await app.request("/api/plugins/custom-slides");
    const listBody = (await listResponse.json()) as {
      slideSets: Array<{ id: string }>;
    };

    expect(listBody.slideSets).toHaveLength(0);
  });

  test("DELETE /api/plugins/custom-slides/:id cascades removal to child custom_slides rows", async () => {
    const { app, queryOne } = await createCustomSlidesTestContext();

    const created = (await (
      await app.request("/api/plugins/custom-slides", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "Cascade Target",
          slides: [{ text: "Child one" }, { text: "Child two" }]
        })
      })
    ).json()) as { id: string };

    const beforeDelete = queryOne<{ count: number }>("SELECT count(*) as count FROM custom_slides WHERE set_id = ?", created.id);

    expect(beforeDelete?.count).toBe(2);

    const deleteResponse = await app.request(`/api/plugins/custom-slides/${created.id}`, {
      method: "DELETE"
    });

    expect(deleteResponse.status).toBe(200);

    const afterDelete = queryOne<{ count: number }>("SELECT count(*) as count FROM custom_slides WHERE set_id = ?", created.id);

    expect(afterDelete?.count).toBe(0);
  });

  test("returns 400 for invalid payload", async () => {
    const app = await createCustomSlidesApp();

    const response = await app.request("/api/plugins/custom-slides", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "",
        slides: []
      })
    });

    expect(response.status).toBe(400);
  });

  test("returns 404 for missing set", async () => {
    const app = await createCustomSlidesApp();

    const response = await app.request("/api/plugins/custom-slides/999");
    expect(response.status).toBe(404);
  });
});
