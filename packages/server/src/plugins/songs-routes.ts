import { Hono } from "hono";
import type {
  CreateSongInput,
  SongSectionInput,
  SongSectionType,
  SongsStore,
  UpdateSongInput
} from "./songs-store";
import { SONG_SECTION_TYPES } from "./songs-store";

const isObjectRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null;
};

const parseString = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const parseOptionalString = (value: unknown): string | null | undefined => {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  return parseString(value);
};

const parseSectionType = (value: unknown): SongSectionType | null => {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().toLowerCase();

  if (!SONG_SECTION_TYPES.includes(normalized as SongSectionType)) {
    return null;
  }

  return normalized as SongSectionType;
};

const parseSectionInput = (value: unknown): SongSectionInput | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const type = parseSectionType(value.type);
  const label = typeof value.label === "string" ? value.label : null;
  const lyrics = parseString(value.lyrics);

  if (!type || label === null || !lyrics) {
    return null;
  }

  const parsedOrder =
    typeof value.order === "number" && Number.isInteger(value.order) && value.order >= 0 ? value.order : undefined;

  return {
    type,
    label,
    lyrics,
    ...(parsedOrder !== undefined ? { order: parsedOrder } : {})
  };
};

const parseSectionsInput = (value: unknown): SongSectionInput[] | null => {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }

  const sections = value.map((entry) => parseSectionInput(entry));

  if (sections.some((entry) => entry === null)) {
    return null;
  }

  return sections as SongSectionInput[];
};

const parseCreateInput = (value: unknown): CreateSongInput | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const title = parseString(value.title);
  const sections = parseSectionsInput(value.sections);

  if (!title || !sections) {
    return null;
  }

  const author = parseOptionalString(value.author);
  const key = parseOptionalString(value.key);
  const copyright = parseOptionalString(value.copyright);

  return {
    title,
    ...(author !== undefined ? { author } : {}),
    ...(key !== undefined ? { key } : {}),
    ...(copyright !== undefined ? { copyright } : {}),
    sections
  };
};

const parseUpdateInput = (value: unknown): UpdateSongInput | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const title = parseString(value.title);
  const sections = parseSectionsInput(value.sections);

  if (!title || !sections) {
    return null;
  }

  const author = parseOptionalString(value.author);
  const key = parseOptionalString(value.key);
  const copyright = parseOptionalString(value.copyright);

  return {
    title,
    ...(author !== undefined ? { author } : {}),
    ...(key !== undefined ? { key } : {}),
    ...(copyright !== undefined ? { copyright } : {}),
    sections
  };
};

const parseSongId = (value: string): string | null => {
  if (!/^[0-9]+$/.test(value)) {
    return null;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return null;
  }

  return String(parsed);
};

export interface CreateSongsRoutesOptions {
  songsStore: SongsStore;
}

export const createSongsRoutes = (options: CreateSongsRoutesOptions): Hono => {
  const app = new Hono();

  app.get("/", async (c) => {
    const songs = await options.songsStore.listSongs();
    return c.json({ songs });
  });

  app.get("/search", async (c) => {
    const query = c.req.query("q") ?? "";
    const songs = await options.songsStore.searchSongs(query);
    return c.json({ songs });
  });

  app.get("/:id", async (c) => {
    const songId = parseSongId(c.req.param("id"));

    if (!songId) {
      return c.json({ error: "Invalid song id" }, 400);
    }

    const song = await options.songsStore.getSongById(songId);

    if (!song) {
      return c.json({ error: "Song not found" }, 404);
    }

    return c.json(song);
  });

  app.post("/", async (c) => {
    const payload = await c.req.json();
    const input = parseCreateInput(payload);

    if (!input) {
      return c.json({ error: "Invalid song payload" }, 400);
    }

    const created = await options.songsStore.createSong(input);
    return c.json(created, 201);
  });

  app.put("/:id", async (c) => {
    const songId = parseSongId(c.req.param("id"));

    if (!songId) {
      return c.json({ error: "Invalid song id" }, 400);
    }

    const payload = await c.req.json();
    const input = parseUpdateInput(payload);

    if (!input) {
      return c.json({ error: "Invalid song payload" }, 400);
    }

    const updated = await options.songsStore.updateSong(songId, input);

    if (!updated) {
      return c.json({ error: "Song not found" }, 404);
    }

    return c.json(updated);
  });

  app.delete("/:id", async (c) => {
    const songId = parseSongId(c.req.param("id"));

    if (!songId) {
      return c.json({ error: "Invalid song id" }, 400);
    }

    const deleted = await options.songsStore.deleteSong(songId);

    if (deleted === null) {
      return c.json({ error: "Invalid song id" }, 400);
    }

    if (!deleted) {
      return c.json({ error: "Song not found" }, 404);
    }

    return c.json({ ok: true, removedSongId: songId });
  });

  return app;
};
