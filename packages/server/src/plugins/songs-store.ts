import { asc, desc, eq, inArray, like, or, sql } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import { songSections, songs } from "../db/schema";

export const SONG_SECTION_TYPES = [
  "verse",
  "chorus",
  "bridge",
  "pre-chorus",
  "tag",
  "intro",
  "outro"
] as const;

export type SongSectionType = (typeof SONG_SECTION_TYPES)[number];

export interface SongSectionRecord {
  id: string;
  songId: string;
  type: SongSectionType;
  label: string;
  lyrics: string;
  order: number;
}

export interface SongSummary {
  id: string;
  title: string;
  author: string | null;
  key: string | null;
  copyright: string | null;
  createdAt: string;
  updatedAt: string;
  sectionCount: number;
}

export interface SongRecord extends SongSummary {
  sections: SongSectionRecord[];
}

export interface SongSectionInput {
  type: SongSectionType;
  label: string;
  lyrics: string;
  order?: number;
}

export interface CreateSongInput {
  title: string;
  author?: string | null;
  key?: string | null;
  copyright?: string | null;
  sections: SongSectionInput[];
}

export interface UpdateSongInput {
  title: string;
  author?: string | null;
  key?: string | null;
  copyright?: string | null;
  sections: SongSectionInput[];
}

export interface SongsStore {
  listSongs(): Promise<SongSummary[]>;
  getSongById(songId: string): Promise<SongRecord | null>;
  createSong(input: CreateSongInput): Promise<SongRecord>;
  updateSong(songId: string, input: UpdateSongInput): Promise<SongRecord | null>;
  deleteSong(songId: string): Promise<boolean | null>;
  searchSongs(query: string): Promise<SongSummary[]>;
}

const parseId = (value: string): number | null => {
  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const toIsoString = (value: number | null): string => {
  if (!value) {
    return new Date(0).toISOString();
  }

  return new Date(value).toISOString();
};

const formatSectionTypeLabel = (sectionType: SongSectionType): string => {
  return sectionType
    .split("-")
    .map((segment) => segment[0]?.toUpperCase() + segment.slice(1))
    .join(" ");
};

const normalizeOptionalString = (value: string | null | undefined): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const normalizeSections = (sections: SongSectionInput[]): Array<SongSectionInput & { order: number }> => {
  const ordered = sections
    .map((section, index) => ({
      ...section,
      order: Number.isInteger(section.order) && (section.order as number) >= 0 ? (section.order as number) : index,
      _index: index
    }))
    .sort((left, right) => left.order - right.order || left._index - right._index)
    .map((section, index) => {
      const label = section.label.trim().length > 0 ? section.label.trim() : `${formatSectionTypeLabel(section.type)} ${index + 1}`;

      return {
        type: section.type,
        label,
        lyrics: section.lyrics.trim(),
        order: index
      };
    });

  return ordered;
};

const toSongSectionRecord = (row: typeof songSections.$inferSelect): SongSectionRecord => {
  return {
    id: String(row.id),
    songId: String(row.songId),
    type: row.type,
    label: row.label,
    lyrics: row.lyrics,
    order: row.order
  };
};

const toSongSummary = (
  songRow: typeof songs.$inferSelect,
  sectionCount: number
): SongSummary => {
  return {
    id: String(songRow.id),
    title: songRow.title,
    author: songRow.author,
    key: songRow.key,
    copyright: songRow.copyright,
    createdAt: toIsoString(songRow.createdAt),
    updatedAt: toIsoString(songRow.updatedAt),
    sectionCount
  };
};

const toSongRecord = (
  songRow: typeof songs.$inferSelect,
  sections: typeof songSections.$inferSelect[]
): SongRecord => {
  return {
    ...toSongSummary(songRow, sections.length),
    sections: sections
      .slice()
      .sort((left, right) => left.order - right.order || left.id - right.id)
      .map((sectionRow) => toSongSectionRecord(sectionRow))
  };
};

const mapSectionCounts = (entries: Array<{ songId: number; sectionCount: number }>): Map<number, number> => {
  return new Map(entries.map((entry) => [entry.songId, entry.sectionCount]));
};

export class DatabaseSongsStore implements SongsStore {
  private readonly db: AppDatabase;

  public constructor(db: AppDatabase) {
    this.db = db;
  }

  public async listSongs(): Promise<SongSummary[]> {
    const songRows = this.db.select().from(songs).orderBy(desc(songs.updatedAt), desc(songs.id)).all();

    if (songRows.length === 0) {
      return [];
    }

    const ids = songRows.map((row) => row.id);
    const sectionCounts = this.db
      .select({
        songId: songSections.songId,
        sectionCount: sql<number>`count(*)`
      })
      .from(songSections)
      .where(inArray(songSections.songId, ids))
      .groupBy(songSections.songId)
      .all();

    const countsBySongId = mapSectionCounts(sectionCounts);

    return songRows.map((songRow) => toSongSummary(songRow, countsBySongId.get(songRow.id) ?? 0));
  }

  public async getSongById(songId: string): Promise<SongRecord | null> {
    const parsedId = parseId(songId);

    if (!parsedId) {
      return null;
    }

    const songRow = this.db.select().from(songs).where(eq(songs.id, parsedId)).get();

    if (!songRow) {
      return null;
    }

    const sectionRows = this.db
      .select()
      .from(songSections)
      .where(eq(songSections.songId, parsedId))
      .orderBy(asc(songSections.order), asc(songSections.id))
      .all();

    return toSongRecord(songRow, sectionRows);
  }

  public async createSong(input: CreateSongInput): Promise<SongRecord> {
    this.db
      .insert(songs)
      .values({
        title: input.title.trim(),
        author: normalizeOptionalString(input.author),
        key: normalizeOptionalString(input.key),
        copyright: normalizeOptionalString(input.copyright)
      })
      .run();

    const created = this.db.select().from(songs).orderBy(asc(songs.id)).all().at(-1);

    if (!created) {
      throw new Error("Failed to create song");
    }

    const normalizedSections = normalizeSections(input.sections);

    this.db
      .insert(songSections)
      .values(
        normalizedSections.map((section) => ({
          songId: created.id,
          type: section.type,
          label: section.label,
          lyrics: section.lyrics,
          order: section.order
        }))
      )
      .run();

    const sectionRows = this.db
      .select()
      .from(songSections)
      .where(eq(songSections.songId, created.id))
      .orderBy(asc(songSections.order), asc(songSections.id))
      .all();

    return toSongRecord(created, sectionRows);
  }

  public async updateSong(songId: string, input: UpdateSongInput): Promise<SongRecord | null> {
    const parsedId = parseId(songId);

    if (!parsedId) {
      return null;
    }

    const existing = this.db.select({ id: songs.id }).from(songs).where(eq(songs.id, parsedId)).get();

    if (!existing) {
      return null;
    }

    this.db
      .update(songs)
      .set({
        title: input.title.trim(),
        author: normalizeOptionalString(input.author),
        key: normalizeOptionalString(input.key),
        copyright: normalizeOptionalString(input.copyright),
        updatedAt: sql`(unixepoch() * 1000)`
      })
      .where(eq(songs.id, parsedId))
      .run();

    this.db.delete(songSections).where(eq(songSections.songId, parsedId)).run();

    const normalizedSections = normalizeSections(input.sections);

    this.db
      .insert(songSections)
      .values(
        normalizedSections.map((section) => ({
          songId: parsedId,
          type: section.type,
          label: section.label,
          lyrics: section.lyrics,
          order: section.order
        }))
      )
      .run();

    const songRow = this.db.select().from(songs).where(eq(songs.id, parsedId)).get();

    if (!songRow) {
      throw new Error("Updated song is unavailable");
    }

    const sectionRows = this.db
      .select()
      .from(songSections)
      .where(eq(songSections.songId, parsedId))
      .orderBy(asc(songSections.order), asc(songSections.id))
      .all();

    return toSongRecord(songRow, sectionRows);
  }

  public async deleteSong(songId: string): Promise<boolean | null> {
    const parsedId = parseId(songId);

    if (!parsedId) {
      return null;
    }

    const existing = this.db.select({ id: songs.id }).from(songs).where(eq(songs.id, parsedId)).get();

    if (!existing) {
      return false;
    }

    this.db.delete(songs).where(eq(songs.id, parsedId)).run();

    return true;
  }

  public async searchSongs(query: string): Promise<SongSummary[]> {
    const trimmed = query.trim();

    if (trimmed.length === 0) {
      return this.listSongs();
    }

    const likePattern = `%${trimmed}%`;

    const matches = this.db
      .select({ id: songs.id })
      .from(songs)
      .leftJoin(songSections, eq(songSections.songId, songs.id))
      .where(or(like(songs.title, likePattern), like(songSections.lyrics, likePattern)))
      .groupBy(songs.id)
      .orderBy(desc(songs.updatedAt), desc(songs.id))
      .all();

    if (matches.length === 0) {
      return [];
    }

    const matchIds = matches.map((entry) => entry.id);

    const songRows = this.db.select().from(songs).where(inArray(songs.id, matchIds)).all();
    const sectionCounts = this.db
      .select({
        songId: songSections.songId,
        sectionCount: sql<number>`count(*)`
      })
      .from(songSections)
      .where(inArray(songSections.songId, matchIds))
      .groupBy(songSections.songId)
      .all();

    const rowById = new Map(songRows.map((row) => [row.id, row]));
    const countsBySongId = mapSectionCounts(sectionCounts);

    return matchIds
      .map((id) => rowById.get(id))
      .filter((row): row is typeof songs.$inferSelect => row !== undefined)
      .map((songRow) => toSongSummary(songRow, countsBySongId.get(songRow.id) ?? 0));
  }
}

export class InMemorySongsStore implements SongsStore {
  private songs: SongRecord[] = [];
  private nextSongId = 1;
  private nextSectionId = 1;

  public async listSongs(): Promise<SongSummary[]> {
    return this.songs
      .slice()
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt) || Number.parseInt(right.id, 10) - Number.parseInt(left.id, 10))
      .map((song) => ({
        id: song.id,
        title: song.title,
        author: song.author,
        key: song.key,
        copyright: song.copyright,
        createdAt: song.createdAt,
        updatedAt: song.updatedAt,
        sectionCount: song.sections.length
      }));
  }

  public async getSongById(songId: string): Promise<SongRecord | null> {
    const existing = this.songs.find((song) => song.id === songId);

    if (!existing) {
      return null;
    }

    return {
      ...existing,
      sections: existing.sections.map((section) => ({ ...section }))
    };
  }

  public async createSong(input: CreateSongInput): Promise<SongRecord> {
    const id = String(this.nextSongId++);
    const now = new Date().toISOString();
    const normalizedSections = normalizeSections(input.sections);

    const record: SongRecord = {
      id,
      title: input.title.trim(),
      author: normalizeOptionalString(input.author),
      key: normalizeOptionalString(input.key),
      copyright: normalizeOptionalString(input.copyright),
      createdAt: now,
      updatedAt: now,
      sectionCount: normalizedSections.length,
      sections: normalizedSections.map((section) => ({
        id: String(this.nextSectionId++),
        songId: id,
        type: section.type,
        label: section.label,
        lyrics: section.lyrics,
        order: section.order
      }))
    };

    this.songs.push(record);
    return {
      ...record,
      sections: record.sections.map((section) => ({ ...section }))
    };
  }

  public async updateSong(songId: string, input: UpdateSongInput): Promise<SongRecord | null> {
    const index = this.songs.findIndex((song) => song.id === songId);

    if (index < 0) {
      return null;
    }

    const existing = this.songs[index];

    if (!existing) {
      return null;
    }

    const normalizedSections = normalizeSections(input.sections);

    const updated: SongRecord = {
      ...existing,
      title: input.title.trim(),
      author: normalizeOptionalString(input.author),
      key: normalizeOptionalString(input.key),
      copyright: normalizeOptionalString(input.copyright),
      updatedAt: new Date().toISOString(),
      sectionCount: normalizedSections.length,
      sections: normalizedSections.map((section) => ({
        id: String(this.nextSectionId++),
        songId,
        type: section.type,
        label: section.label,
        lyrics: section.lyrics,
        order: section.order
      }))
    };

    this.songs[index] = updated;

    return {
      ...updated,
      sections: updated.sections.map((section) => ({ ...section }))
    };
  }

  public async deleteSong(songId: string): Promise<boolean | null> {
    const before = this.songs.length;
    this.songs = this.songs.filter((song) => song.id !== songId);

    return this.songs.length < before;
  }

  public async searchSongs(query: string): Promise<SongSummary[]> {
    const trimmed = query.trim().toLowerCase();

    if (trimmed.length === 0) {
      return this.listSongs();
    }

    return this.songs
      .filter((song) => {
        if (song.title.toLowerCase().includes(trimmed)) {
          return true;
        }

        return song.sections.some((section) => section.lyrics.toLowerCase().includes(trimmed));
      })
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt) || Number.parseInt(right.id, 10) - Number.parseInt(left.id, 10))
      .map((song) => ({
        id: song.id,
        title: song.title,
        author: song.author,
        key: song.key,
        copyright: song.copyright,
        createdAt: song.createdAt,
        updatedAt: song.updatedAt,
        sectionCount: song.sections.length
      }));
  }
}

export const createSongsStore = (db: AppDatabase): SongsStore => {
  return new DatabaseSongsStore(db);
};

export const createInMemorySongsStore = (): SongsStore => {
  return new InMemorySongsStore();
};
