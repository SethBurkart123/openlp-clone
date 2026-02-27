import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app";
import { closeDatabaseConnection } from "../src/db/client";
import { initializeDatabase } from "../src/db/migrate";
import { createServiceStore } from "../src/services/store";
import { createThemeStore } from "../src/themes/store";

interface TestArtifact {
  dir: string;
  close: () => void;
}

const testArtifacts: TestArtifact[] = [];

const createServiceApp = async () => {
  const dir = mkdtempSync(join(tmpdir(), "wp-service-api-"));
  const dbPath = join(dir, "app.sqlite");

  const connection = initializeDatabase(dbPath);
  const themeStore = createThemeStore(connection.db);
  await themeStore.ensureDefaultTheme();
  const serviceStore = createServiceStore(connection.db);

  const { app } = createApp({
    themeStore,
    serviceStore
  });

  testArtifacts.push({
    dir,
    close: () => closeDatabaseConnection(connection)
  });

  return app;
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

describe("service routes", () => {
  test("POST /api/services creates a new service", async () => {
    const app = await createServiceApp();

    const response = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Sunday AM" })
    });

    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      id: string;
      name: string;
      createdAt: string;
      updatedAt: string;
    };

    expect(body.name).toBe("Sunday AM");
    expect(body.id).toBeTruthy();
    expect(new Date(body.createdAt).toISOString()).toBe(body.createdAt);
    expect(new Date(body.updatedAt).toISOString()).toBe(body.updatedAt);
  });

  test("POST /api/services validates payload", async () => {
    const app = await createServiceApp();

    const response = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "   " })
    });

    expect(response.status).toBe(400);
  });

  test("GET /api/services lists services newest first", async () => {
    const app = await createServiceApp();

    const firstCreateResponse = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "First Service" })
    });

    const secondCreateResponse = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Second Service" })
    });

    const firstCreated = (await firstCreateResponse.json()) as { id: string };
    const secondCreated = (await secondCreateResponse.json()) as { id: string };

    const response = await app.request("/api/services");

    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      services: Array<{ id: string; name: string }>;
    };

    expect(body.services).toHaveLength(2);
    expect(body.services[0]).toMatchObject({ id: secondCreated.id, name: "Second Service" });
    expect(body.services[1]).toMatchObject({ id: firstCreated.id, name: "First Service" });
  });

  test("GET /api/services supports limit and rejects invalid limit", async () => {
    const app = await createServiceApp();

    await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "One" })
    });

    await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Two" })
    });

    const limitedResponse = await app.request("/api/services?limit=1");

    expect(limitedResponse.status).toBe(200);

    const limitedBody = (await limitedResponse.json()) as {
      services: Array<{ id: string; name: string }>;
    };

    expect(limitedBody.services).toHaveLength(1);
    expect(limitedBody.services[0]).toMatchObject({ name: "Two" });

    const invalidResponse = await app.request("/api/services?limit=abc");
    expect(invalidResponse.status).toBe(400);
  });

  test("GET /api/services/latest returns most recent service", async () => {
    const app = await createServiceApp();

    const firstCreateResponse = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Early Service" })
    });

    const secondCreateResponse = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Latest Service" })
    });

    const firstCreated = (await firstCreateResponse.json()) as { id: string };
    const secondCreated = (await secondCreateResponse.json()) as { id: string };

    const response = await app.request("/api/services/latest");

    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      id: string;
      name: string;
    };

    expect(body).toMatchObject({ id: secondCreated.id, name: "Latest Service" });
    expect(body.id).not.toBe(firstCreated.id);
  });

  test("GET /api/services/latest returns 404 when no services exist", async () => {
    const app = await createServiceApp();

    const response = await app.request("/api/services/latest");

    expect(response.status).toBe(404);
  });

  test("GET /api/services/:id returns service with ordered items", async () => {
    const app = await createServiceApp();

    const createResponse = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Main Service" })
    });

    const created = (await createResponse.json()) as { id: string };

    await app.request(`/api/services/${created.id}/items`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pluginType: "custom-slides",
        contentId: "content-1"
      })
    });

    await app.request(`/api/services/${created.id}/items`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pluginType: "songs",
        contentId: "song-1"
      })
    });

    const response = await app.request(`/api/services/${created.id}`);
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      id: string;
      items: Array<{ pluginType: string; contentId: string; order: number }>;
    };

    expect(body.id).toBe(created.id);
    expect(body.items).toHaveLength(2);
    expect(body.items[0]).toMatchObject({ pluginType: "custom-slides", contentId: "content-1", order: 0 });
    expect(body.items[1]).toMatchObject({ pluginType: "songs", contentId: "song-1", order: 1 });
  });

  test("GET /api/services/:id returns 404 for missing service", async () => {
    const app = await createServiceApp();

    const response = await app.request("/api/services/999");

    expect(response.status).toBe(404);
  });

  test("POST /api/services/:id/items adds item", async () => {
    const app = await createServiceApp();

    const createResponse = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Service" })
    });

    const created = (await createResponse.json()) as { id: string };

    const response = await app.request(`/api/services/${created.id}/items`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pluginType: "custom-slides",
        contentId: "content-a",
        themeId: "1"
      })
    });

    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      id: string;
      serviceId: string;
      pluginType: string;
      contentId: string;
      order: number;
      themeId: string | null;
    };

    expect(body.serviceId).toBe(created.id);
    expect(body.pluginType).toBe("custom-slides");
    expect(body.contentId).toBe("content-a");
    expect(body.order).toBe(0);
    expect(body.themeId).toBe("1");
  });

  test("POST /api/services/:id/items validates payload", async () => {
    const app = await createServiceApp();

    const createResponse = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Service" })
    });

    const created = (await createResponse.json()) as { id: string };

    const response = await app.request(`/api/services/${created.id}/items`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pluginType: "",
        contentId: "content-a"
      })
    });

    expect(response.status).toBe(400);
  });

  test("DELETE /api/services/:id/items/:itemId removes item and reorders remaining", async () => {
    const app = await createServiceApp();

    const createResponse = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Service" })
    });

    const created = (await createResponse.json()) as { id: string };

    const first = (await (
      await app.request(`/api/services/${created.id}/items`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          pluginType: "custom-slides",
          contentId: "content-1"
        })
      })
    ).json()) as { id: string };

    await app.request(`/api/services/${created.id}/items`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pluginType: "songs",
        contentId: "content-2"
      })
    });

    const deleteResponse = await app.request(`/api/services/${created.id}/items/${first.id}`, {
      method: "DELETE"
    });

    expect(deleteResponse.status).toBe(200);

    const serviceResponse = await app.request(`/api/services/${created.id}`);
    const service = (await serviceResponse.json()) as { items: Array<{ contentId: string; order: number }> };

    expect(service.items).toHaveLength(1);
    expect(service.items[0]).toMatchObject({ contentId: "content-2", order: 0 });
  });

  test("DELETE /api/services/:id/items/:itemId returns 404 for missing item", async () => {
    const app = await createServiceApp();

    const createResponse = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Service" })
    });

    const created = (await createResponse.json()) as { id: string };

    const deleteResponse = await app.request(`/api/services/${created.id}/items/777`, {
      method: "DELETE"
    });

    expect(deleteResponse.status).toBe(404);
  });

  test("PUT /api/services/:id/items/:itemId/theme updates item theme assignment", async () => {
    const app = await createServiceApp();

    const createResponse = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Service" })
    });

    const created = (await createResponse.json()) as { id: string };

    const createdItem = (await (
      await app.request(`/api/services/${created.id}/items`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          pluginType: "custom-slides",
          contentId: "first"
        })
      })
    ).json()) as { id: string; themeId: string | null };

    expect(createdItem.themeId).toBeNull();

    const updateResponse = await app.request(`/api/services/${created.id}/items/${createdItem.id}/theme`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        themeId: "1"
      })
    });

    expect(updateResponse.status).toBe(200);

    const updated = (await updateResponse.json()) as { themeId: string | null };
    expect(updated.themeId).toBe("1");

    const clearResponse = await app.request(`/api/services/${created.id}/items/${createdItem.id}/theme`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        themeId: null
      })
    });

    expect(clearResponse.status).toBe(200);

    const cleared = (await clearResponse.json()) as { themeId: string | null };
    expect(cleared.themeId).toBeNull();
  });

  test("PUT /api/services/:id/items/:itemId/theme validates payload", async () => {
    const app = await createServiceApp();

    const createResponse = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Service" })
    });

    const created = (await createResponse.json()) as { id: string };

    const item = (await (
      await app.request(`/api/services/${created.id}/items`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          pluginType: "custom-slides",
          contentId: "first"
        })
      })
    ).json()) as { id: string };

    const response = await app.request(`/api/services/${created.id}/items/${item.id}/theme`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        themeId: "not-a-number"
      })
    });

    expect(response.status).toBe(400);
  });

  test("PUT /api/services/:id/items/reorder applies requested order", async () => {
    const app = await createServiceApp();

    const createResponse = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Service" })
    });

    const created = (await createResponse.json()) as { id: string };

    const first = (await (
      await app.request(`/api/services/${created.id}/items`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          pluginType: "custom-slides",
          contentId: "first"
        })
      })
    ).json()) as { id: string };

    const second = (await (
      await app.request(`/api/services/${created.id}/items`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          pluginType: "songs",
          contentId: "second"
        })
      })
    ).json()) as { id: string };

    const response = await app.request(`/api/services/${created.id}/items/reorder`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        itemIds: [second.id, first.id]
      })
    });

    expect(response.status).toBe(200);

    const body = (await response.json()) as { items: Array<{ id: string; order: number }> };
    expect(body.items).toHaveLength(2);
    expect(body.items[0]).toMatchObject({ id: second.id, order: 0 });
    expect(body.items[1]).toMatchObject({ id: first.id, order: 1 });
  });

  test("PUT /api/services/:id/items/reorder rejects mismatched ids", async () => {
    const app = await createServiceApp();

    const createResponse = await app.request("/api/services", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Service" })
    });

    const created = (await createResponse.json()) as { id: string };

    await app.request(`/api/services/${created.id}/items`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pluginType: "custom-slides",
        contentId: "first"
      })
    });

    const response = await app.request(`/api/services/${created.id}/items/reorder`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        itemIds: ["999"]
      })
    });

    expect(response.status).toBe(400);
  });
});
