import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app";
import { closeDatabaseConnection } from "../src/db/client";
import { initializeDatabase } from "../src/db/migrate";
import { createSongsStore } from "../src/plugins/songs-store";
import { createServiceStore } from "../src/services/store";
import { createThemeStore } from "../src/themes/store";

interface TestArtifact {
  dir: string;
  close: () => void;
}

const artifacts: TestArtifact[] = [];

const createSongsApiApp = async () => {
  const dir = mkdtempSync(join(tmpdir(), "wp-songs-api-"));
  const dbPath = join(dir, "app.sqlite");

  const connection = initializeDatabase(dbPath);
  const themeStore = createThemeStore(connection.db);
  await themeStore.ensureDefaultTheme();

  const serviceStore = createServiceStore(connection.db);
  const songsStore = createSongsStore(connection.db);

  const { app } = createApp({
    themeStore,
    serviceStore,
    songsStore
  });

  artifacts.push({
    dir,
    close: () => closeDatabaseConnection(connection)
  });

  return {
    app,
    queryOne: <T>(sqlStatement: string, songId: string) => {
      const query = connection.sqlite.query(sqlStatement);
      return (query.get(songId) as T | null) ?? null;
    }
  };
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

describe("songs plugin routes", () => {
  test("POST /api/plugins/songs creates a song with ordered sections", async () => {
    const { app } = await createSongsApiApp();

    const response = await app.request("/api/plugins/songs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Amazing Grace",
        author: "John Newton",
        key: "G",
        sections: [
          { type: "verse", label: "Verse 1", lyrics: "Amazing grace" },
          { type: "chorus", label: "Chorus", lyrics: "My chains are gone" }
        ]
      })
    });

    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      id: string;
      title: string;
      sections: Array<{ label: string; order: number; type: string; lyrics: string }>;
    };

    expect(body.id).toBeTruthy();
    expect(body.title).toBe("Amazing Grace");
    expect(body.sections).toHaveLength(2);
    expect(body.sections[0]).toMatchObject({ label: "Verse 1", order: 0, type: "verse" });
    expect(body.sections[1]).toMatchObject({ label: "Chorus", order: 1, type: "chorus" });
  });

  test("GET /api/plugins/songs returns created songs with section counts", async () => {
    const { app } = await createSongsApiApp();

    await app.request("/api/plugins/songs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "How Great Is Our God",
        sections: [
          { type: "verse", label: "Verse 1", lyrics: "The splendor of the King" },
          { type: "chorus", label: "Chorus", lyrics: "How great is our God" }
        ]
      })
    });

    const response = await app.request("/api/plugins/songs");
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      songs: Array<{ id: string; title: string; sectionCount: number }>;
    };

    expect(body.songs).toHaveLength(1);
    expect(body.songs[0]).toMatchObject({
      title: "How Great Is Our God",
      sectionCount: 2
    });
  });

  test("GET /api/plugins/songs/:id returns sections in stored order", async () => {
    const { app } = await createSongsApiApp();

    const created = (await (
      await app.request("/api/plugins/songs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "Order Song",
          sections: [
            { type: "bridge", label: "Bridge", lyrics: "Bridge line", order: 2 },
            { type: "verse", label: "Verse 1", lyrics: "Verse line", order: 0 },
            { type: "chorus", label: "Chorus", lyrics: "Chorus line", order: 1 }
          ]
        })
      })
    ).json()) as { id: string };

    const response = await app.request(`/api/plugins/songs/${created.id}`);
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      sections: Array<{ label: string; order: number }>;
    };

    expect(body.sections.map((section) => section.label)).toEqual(["Verse 1", "Chorus", "Bridge"]);
    expect(body.sections.map((section) => section.order)).toEqual([0, 1, 2]);
  });

  test("auto-labels sections when empty labels are provided", async () => {
    const { app } = await createSongsApiApp();

    const response = await app.request("/api/plugins/songs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Label Song",
        sections: [
          { type: "verse", label: " ", lyrics: "Line 1" },
          { type: "chorus", label: " ", lyrics: "Line 2" }
        ]
      })
    });

    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      sections: Array<{ label: string }>;
    };

    expect(body.sections[0]?.label).toBe("Verse 1");
    expect(body.sections[1]?.label).toBe("Chorus 2");
  });

  test("PUT /api/plugins/songs/:id updates metadata and section ordering", async () => {
    const { app } = await createSongsApiApp();

    const created = (await (
      await app.request("/api/plugins/songs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "Before",
          author: "Unknown",
          key: "C",
          sections: [{ type: "verse", label: "Verse 1", lyrics: "Before line" }]
        })
      })
    ).json()) as { id: string };

    const response = await app.request(`/api/plugins/songs/${created.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "After",
        author: "Writer",
        key: "D",
        sections: [
          { type: "chorus", label: "Chorus", lyrics: "After chorus" },
          { type: "verse", label: "Verse 1", lyrics: "After verse" }
        ]
      })
    });

    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      title: string;
      author: string | null;
      key: string | null;
      sections: Array<{ label: string; order: number }>;
    };

    expect(body.title).toBe("After");
    expect(body.author).toBe("Writer");
    expect(body.key).toBe("D");
    expect(body.sections).toHaveLength(2);
    expect(body.sections[0]).toMatchObject({ label: "Chorus", order: 0, type: "chorus", lyrics: "After chorus" });
    expect(body.sections[1]).toMatchObject({ label: "Verse 1", order: 1, type: "verse", lyrics: "After verse" });
  });

  test("GET /api/plugins/songs/search?q matches title and lyrics", async () => {
    const { app } = await createSongsApiApp();

    await app.request("/api/plugins/songs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Amazing Love",
        sections: [{ type: "verse", label: "Verse 1", lyrics: "I am forgiven" }]
      })
    });

    await app.request("/api/plugins/songs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Cornerstone",
        sections: [{ type: "verse", label: "Verse 1", lyrics: "My hope is built" }]
      })
    });

    const titleMatch = await app.request("/api/plugins/songs/search?q=Amazing");
    const lyricsMatch = await app.request("/api/plugins/songs/search?q=hope");

    const titleBody = (await titleMatch.json()) as { songs: Array<{ title: string }> };
    const lyricsBody = (await lyricsMatch.json()) as { songs: Array<{ title: string }> };

    expect(titleBody.songs.map((song) => song.title)).toEqual(["Amazing Love"]);
    expect(lyricsBody.songs.map((song) => song.title)).toEqual(["Cornerstone"]);
  });

  test("GET /api/plugins/songs/search without query returns all songs", async () => {
    const { app } = await createSongsApiApp();

    await app.request("/api/plugins/songs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Song One",
        sections: [{ type: "verse", label: "Verse 1", lyrics: "Line one" }]
      })
    });

    await app.request("/api/plugins/songs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Song Two",
        sections: [{ type: "verse", label: "Verse 1", lyrics: "Line two" }]
      })
    });

    const response = await app.request("/api/plugins/songs/search");
    expect(response.status).toBe(200);

    const body = (await response.json()) as { songs: Array<{ title: string }> };
    expect(body.songs).toHaveLength(2);
  });

  test("DELETE /api/plugins/songs/:id removes song and cascades sections", async () => {
    const { app, queryOne } = await createSongsApiApp();

    const created = (await (
      await app.request("/api/plugins/songs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: "Delete Me",
          sections: [
            { type: "verse", label: "Verse 1", lyrics: "Line 1" },
            { type: "chorus", label: "Chorus", lyrics: "Line 2" }
          ]
        })
      })
    ).json()) as { id: string };

    const beforeDelete = queryOne<{ count: number }>("SELECT count(*) as count FROM song_sections WHERE song_id = ?", created.id);
    expect(beforeDelete?.count).toBe(2);

    const deleteResponse = await app.request(`/api/plugins/songs/${created.id}`, {
      method: "DELETE"
    });

    expect(deleteResponse.status).toBe(200);

    const listResponse = await app.request("/api/plugins/songs");
    const listBody = (await listResponse.json()) as {
      songs: Array<{ id: string }>;
    };

    expect(listBody.songs).toHaveLength(0);

    const afterDelete = queryOne<{ count: number }>("SELECT count(*) as count FROM song_sections WHERE song_id = ?", created.id);
    expect(afterDelete?.count).toBe(0);
  });

  test("returns 400 for invalid song payload", async () => {
    const { app } = await createSongsApiApp();

    const response = await app.request("/api/plugins/songs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "",
        sections: []
      })
    });

    expect(response.status).toBe(400);
  });

  test("returns 400 for malformed song id on GET/PUT/DELETE routes", async () => {
    const { app } = await createSongsApiApp();

    const getResponse = await app.request("/api/plugins/songs/1abc");
    expect(getResponse.status).toBe(400);

    const putResponse = await app.request("/api/plugins/songs/1abc", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Malformed",
        sections: [{ type: "verse", label: "Verse 1", lyrics: "Line" }]
      })
    });
    expect(putResponse.status).toBe(400);

    const deleteResponse = await app.request("/api/plugins/songs/1abc", {
      method: "DELETE"
    });
    expect(deleteResponse.status).toBe(400);
  });

  test("returns 404 for unknown song id", async () => {
    const { app } = await createSongsApiApp();

    const response = await app.request("/api/plugins/songs/9999");
    expect(response.status).toBe(404);
  });
});
