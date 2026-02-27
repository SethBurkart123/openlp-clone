import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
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

const createImagesApiApp = async () => {
  const dir = mkdtempSync(join(tmpdir(), "wp-images-api-"));
  const dbPath = join(dir, "app.sqlite");
  const mediaRootDirectory = join(dir, "media");
  const imagesMediaDirectory = join(mediaRootDirectory, "images");

  mkdirSync(imagesMediaDirectory, { recursive: true });

  const connection = initializeDatabase(dbPath);
  const themeStore = createThemeStore(connection.db);
  await themeStore.ensureDefaultTheme();

  const serviceStore = createServiceStore(connection.db);
  const imagesStore = createImagesStore(connection.db);

  const { app } = createApp({
    themeStore,
    serviceStore,
    imagesStore,
    mediaRootDirectory,
    imagesMediaDirectory
  });

  artifacts.push({
    dir,
    close: () => closeDatabaseConnection(connection)
  });

  return {
    app,
    mediaRootDirectory,
    imagesMediaDirectory,
    queryOne: <T>(sqlStatement: string, id: string) => {
      const query = connection.sqlite.query(sqlStatement);
      return (query.get(id) as T | null) ?? null;
    }
  };
};

const createPngBytes = (): ArrayBuffer => {
  const base64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9H9dUAAAAASUVORK5CYII=";
  const binary = Buffer.from(base64, "base64");
  return binary.buffer.slice(binary.byteOffset, binary.byteOffset + binary.byteLength);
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

describe("images plugin routes", () => {
  test("POST /api/plugins/images/upload stores image and GET /api/plugins/images lists it", async () => {
    const { app, imagesMediaDirectory } = await createImagesApiApp();

    const file = new File([createPngBytes()], "cross.png", { type: "image/png" });
    const form = new FormData();
    form.set("file", file);

    const uploadResponse = await app.request("/api/plugins/images/upload", {
      method: "POST",
      body: form
    });

    expect(uploadResponse.status).toBe(201);

    const created = (await uploadResponse.json()) as {
      id: string;
      filename: string;
      path: string;
      groupId: string | null;
    };

    expect(created.filename).toBe("cross.png");
    expect(created.path).toMatch(/^\/media\/images\/.+\.png$/);
    expect(created.groupId).toBeNull();

    const fileName = created.path.replace("/media/images/", "");
    const diskFile = Bun.file(join(imagesMediaDirectory, fileName));

    expect(await diskFile.exists()).toBe(true);

    const listResponse = await app.request("/api/plugins/images", {
      method: "GET"
    });

    expect(listResponse.status).toBe(200);

    const listed = (await listResponse.json()) as {
      images: Array<{ id: string; filename: string; path: string }>;
      groups: Array<unknown>;
    };

    expect(listed.images).toHaveLength(1);
    expect(listed.images[0]).toMatchObject({
      id: created.id,
      filename: "cross.png"
    });
    expect(listed.groups).toHaveLength(0);

    const staticResponse = await app.request(created.path);
    expect(staticResponse.status).toBe(200);
    expect(staticResponse.headers.get("content-type")).toContain("image/png");

    const staticBody = await staticResponse.arrayBuffer();
    expect(staticBody.byteLength).toBeGreaterThan(0);
  });

  test("POST /api/plugins/images/groups creates group and PUT /api/plugins/images/:id/group assigns image", async () => {
    const { app } = await createImagesApiApp();

    const file = new File([createPngBytes()], "stage.jpg", { type: "image/jpeg" });
    const form = new FormData();
    form.set("file", file);

    const uploadResponse = await app.request("/api/plugins/images/upload", {
      method: "POST",
      body: form
    });

    const createdImage = (await uploadResponse.json()) as { id: string };

    const createGroupResponse = await app.request("/api/plugins/images/groups", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Backgrounds"
      })
    });

    expect(createGroupResponse.status).toBe(201);

    const createdGroup = (await createGroupResponse.json()) as { id: string; name: string };
    expect(createdGroup.name).toBe("Backgrounds");

    const assignResponse = await app.request(`/api/plugins/images/${createdImage.id}/group`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        groupId: createdGroup.id
      })
    });

    expect(assignResponse.status).toBe(200);

    const assigned = (await assignResponse.json()) as { id: string; groupId: string | null };

    expect(assigned.id).toBe(createdImage.id);
    expect(assigned.groupId).toBe(createdGroup.id);

    const listResponse = await app.request("/api/plugins/images");
    const listBody = (await listResponse.json()) as {
      images: Array<{ id: string; groupId: string | null; groupName: string | null }>;
      groups: Array<{ id: string; name: string }>;
    };

    expect(listBody.images[0]).toMatchObject({
      id: createdImage.id,
      groupId: createdGroup.id,
      groupName: "Backgrounds"
    });

    expect(listBody.groups).toHaveLength(1);
    expect(listBody.groups[0]).toMatchObject({
      id: createdGroup.id,
      name: "Backgrounds"
    });
  });

  test("DELETE /api/plugins/images/:id removes image row and disk file", async () => {
    const { app, imagesMediaDirectory, queryOne } = await createImagesApiApp();

    const file = new File([createPngBytes()], "delete-me.png", { type: "image/png" });
    const form = new FormData();
    form.set("file", file);

    const uploadResponse = await app.request("/api/plugins/images/upload", {
      method: "POST",
      body: form
    });

    const created = (await uploadResponse.json()) as { id: string; path: string };

    const fileName = created.path.replace("/media/images/", "");
    const diskPath = join(imagesMediaDirectory, fileName);

    expect(await Bun.file(diskPath).exists()).toBe(true);

    const deleteResponse = await app.request(`/api/plugins/images/${created.id}`, {
      method: "DELETE"
    });

    expect(deleteResponse.status).toBe(200);

    const listResponse = await app.request("/api/plugins/images");
    const listed = (await listResponse.json()) as { images: Array<{ id: string }> };

    expect(listed.images).toHaveLength(0);

    const sqliteCount = queryOne<{ count: number }>("SELECT count(*) as count FROM images WHERE id = ?", created.id);
    expect(sqliteCount?.count).toBe(0);

    expect(await Bun.file(diskPath).exists()).toBe(false);
  });

  test("validates upload and assignment payloads", async () => {
    const { app } = await createImagesApiApp();

    const invalidUpload = await app.request("/api/plugins/images/upload", {
      method: "POST",
      body: new FormData()
    });

    expect(invalidUpload.status).toBe(400);

    const createGroup = await app.request("/api/plugins/images/groups", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Test" })
    });

    const group = (await createGroup.json()) as { id: string };

    const invalidAssign = await app.request("/api/plugins/images/999/group", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ groupId: "abc" })
    });

    expect(invalidAssign.status).toBe(400);

    const assignMissing = await app.request("/api/plugins/images/999/group", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ groupId: group.id })
    });

    expect(assignMissing.status).toBe(404);
  });
});
