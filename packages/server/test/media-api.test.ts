import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app";
import { closeDatabaseConnection } from "../src/db/client";
import { initializeDatabase } from "../src/db/migrate";
import { createMediaStore } from "../src/plugins/media-store";
import { createServiceStore } from "../src/services/store";
import { createThemeStore } from "../src/themes/store";

interface TestArtifact {
  dir: string;
  close: () => void;
}

const artifacts: TestArtifact[] = [];

const createMediaApiApp = async () => {
  const dir = mkdtempSync(join(tmpdir(), "wp-media-api-"));
  const dbPath = join(dir, "app.sqlite");
  const mediaRootDirectory = join(dir, "media");
  const mediaMediaDirectory = join(mediaRootDirectory, "media");

  mkdirSync(mediaMediaDirectory, { recursive: true });

  const connection = initializeDatabase(dbPath);
  const themeStore = createThemeStore(connection.db);
  await themeStore.ensureDefaultTheme();

  const serviceStore = createServiceStore(connection.db);
  const mediaStore = createMediaStore(connection.db);

  const { app } = createApp({
    themeStore,
    serviceStore,
    mediaStore,
    mediaRootDirectory,
    mediaMediaDirectory
  });

  artifacts.push({
    dir,
    close: () => closeDatabaseConnection(connection)
  });

  return {
    app,
    mediaMediaDirectory,
    queryOne: <T>(sqlStatement: string, id: string) => {
      const query = connection.sqlite.query(sqlStatement);
      return (query.get(id) as T | null) ?? null;
    }
  };
};

const createBytes = (size: number): ArrayBuffer => {
  return new Uint8Array(size).buffer;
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

describe("media plugin routes", () => {
  test("POST /api/plugins/media/upload stores video and GET /api/plugins/media lists it", async () => {
    const { app, mediaMediaDirectory } = await createMediaApiApp();

    const file = new File([createBytes(32)], "clip.mp4", { type: "video/mp4" });
    const form = new FormData();
    form.set("file", file);
    form.set("duration", "42");

    const uploadResponse = await app.request("/api/plugins/media/upload", {
      method: "POST",
      body: form
    });

    expect(uploadResponse.status).toBe(201);

    const created = (await uploadResponse.json()) as {
      id: string;
      filename: string;
      path: string;
      mimeType: string;
      mediaType: "video" | "audio";
      duration: number | null;
    };

    expect(created.filename).toBe("clip.mp4");
    expect(created.path).toMatch(/^\/media\/media\/.+\.mp4$/);
    expect(created.mimeType).toBe("video/mp4");
    expect(created.mediaType).toBe("video");
    expect(created.duration).toBe(42);

    const fileName = created.path.replace("/media/media/", "");
    const diskFile = Bun.file(join(mediaMediaDirectory, fileName));
    expect(await diskFile.exists()).toBe(true);

    const listResponse = await app.request("/api/plugins/media", { method: "GET" });
    expect(listResponse.status).toBe(200);

    const listed = (await listResponse.json()) as {
      media: Array<{ id: string; filename: string; mediaType: string }>;
    };

    expect(listed.media).toHaveLength(1);
    expect(listed.media[0]).toMatchObject({
      id: created.id,
      filename: "clip.mp4",
      mediaType: "video"
    });

    const staticResponse = await app.request(created.path);
    expect(staticResponse.status).toBe(200);
    expect(staticResponse.headers.get("content-type")).toContain("video/mp4");
  });

  test("accepts audio upload and infers media type", async () => {
    const { app } = await createMediaApiApp();

    const file = new File([createBytes(48)], "track.mp3", { type: "audio/mpeg" });
    const form = new FormData();
    form.set("file", file);

    const uploadResponse = await app.request("/api/plugins/media/upload", {
      method: "POST",
      body: form
    });

    expect(uploadResponse.status).toBe(201);

    const created = (await uploadResponse.json()) as { mediaType: string; mimeType: string };
    expect(created.mediaType).toBe("audio");
    expect(created.mimeType).toBe("audio/mpeg");
  });

  test("DELETE /api/plugins/media/:id removes metadata and disk file", async () => {
    const { app, mediaMediaDirectory, queryOne } = await createMediaApiApp();

    const file = new File([createBytes(24)], "delete.mp4", { type: "video/mp4" });
    const form = new FormData();
    form.set("file", file);

    const uploadResponse = await app.request("/api/plugins/media/upload", {
      method: "POST",
      body: form
    });

    const created = (await uploadResponse.json()) as { id: string; path: string };
    const fileName = created.path.replace("/media/media/", "");
    const diskPath = join(mediaMediaDirectory, fileName);

    expect(await Bun.file(diskPath).exists()).toBe(true);

    const deleteResponse = await app.request(`/api/plugins/media/${created.id}`, {
      method: "DELETE"
    });

    expect(deleteResponse.status).toBe(200);

    const listResponse = await app.request("/api/plugins/media");
    const listed = (await listResponse.json()) as { media: Array<{ id: string }> };
    expect(listed.media).toHaveLength(0);

    const sqliteCount = queryOne<{ count: number }>("SELECT count(*) as count FROM media_files WHERE id = ?", created.id);
    expect(sqliteCount?.count).toBe(0);

    expect(await Bun.file(diskPath).exists()).toBe(false);
  });

  test("validates upload payloads and media id", async () => {
    const { app } = await createMediaApiApp();

    const missingFile = await app.request("/api/plugins/media/upload", {
      method: "POST",
      body: new FormData()
    });

    expect(missingFile.status).toBe(400);

    const unsupportedFile = new File([createBytes(16)], "notes.txt", { type: "text/plain" });
    const form = new FormData();
    form.set("file", unsupportedFile);

    const unsupportedResponse = await app.request("/api/plugins/media/upload", {
      method: "POST",
      body: form
    });

    expect(unsupportedResponse.status).toBe(400);

    const invalidDelete = await app.request("/api/plugins/media/not-a-number", {
      method: "DELETE"
    });

    expect(invalidDelete.status).toBe(400);
  });
});
