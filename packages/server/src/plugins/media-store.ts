import { asc, eq } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import { mediaFiles } from "../db/schema";

export type MediaType = "video" | "audio";

export interface MediaFileRecord {
  id: string;
  filename: string;
  path: string;
  mimeType: string;
  mediaType: MediaType;
  duration: number | null;
  createdAt: string;
}

export interface CreateMediaFileInput {
  filename: string;
  path: string;
  mimeType: string;
  duration?: number | null;
}

export interface MediaStore {
  listMediaFiles(): Promise<MediaFileRecord[]>;
  getMediaFileById(mediaId: string): Promise<MediaFileRecord | null>;
  createMediaFile(input: CreateMediaFileInput): Promise<MediaFileRecord>;
  deleteMediaFile(mediaId: string): Promise<boolean | null>;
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

const inferMediaType = (mimeType: string): MediaType => {
  return mimeType.toLowerCase().startsWith("video/") ? "video" : "audio";
};

const toMediaFileRecord = (row: typeof mediaFiles.$inferSelect): MediaFileRecord => {
  return {
    id: String(row.id),
    filename: row.filename,
    path: row.path,
    mimeType: row.mimeType,
    mediaType: inferMediaType(row.mimeType),
    duration: row.duration,
    createdAt: toIsoString(row.createdAt)
  };
};

export class DatabaseMediaStore implements MediaStore {
  private readonly db: AppDatabase;

  public constructor(db: AppDatabase) {
    this.db = db;
  }

  public async listMediaFiles(): Promise<MediaFileRecord[]> {
    const rows = this.db.select().from(mediaFiles).orderBy(asc(mediaFiles.createdAt), asc(mediaFiles.id)).all();

    return rows
      .slice()
      .sort((left, right) => right.createdAt - left.createdAt || right.id - left.id)
      .map((row) => toMediaFileRecord(row));
  }

  public async getMediaFileById(mediaId: string): Promise<MediaFileRecord | null> {
    const parsedId = parseId(mediaId);

    if (!parsedId) {
      return null;
    }

    const row = this.db.select().from(mediaFiles).where(eq(mediaFiles.id, parsedId)).get();

    return row ? toMediaFileRecord(row) : null;
  }

  public async createMediaFile(input: CreateMediaFileInput): Promise<MediaFileRecord> {
    this.db
      .insert(mediaFiles)
      .values({
        filename: input.filename,
        path: input.path,
        mimeType: input.mimeType,
        duration: input.duration ?? null
      })
      .run();

    const created = this.db.select().from(mediaFiles).orderBy(asc(mediaFiles.id)).all().at(-1);

    if (!created) {
      throw new Error("Failed to create media record");
    }

    return toMediaFileRecord(created);
  }

  public async deleteMediaFile(mediaId: string): Promise<boolean | null> {
    const parsedId = parseId(mediaId);

    if (!parsedId) {
      return null;
    }

    const existing = this.db.select({ id: mediaFiles.id }).from(mediaFiles).where(eq(mediaFiles.id, parsedId)).get();

    if (!existing) {
      return false;
    }

    this.db.delete(mediaFiles).where(eq(mediaFiles.id, parsedId)).run();

    return true;
  }
}

export class InMemoryMediaStore implements MediaStore {
  private rows: MediaFileRecord[] = [];
  private nextId = 1;

  public async listMediaFiles(): Promise<MediaFileRecord[]> {
    return this.rows
      .slice()
      .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt) || Number.parseInt(right.id, 10) - Number.parseInt(left.id, 10))
      .map((row) => ({ ...row }));
  }

  public async getMediaFileById(mediaId: string): Promise<MediaFileRecord | null> {
    const found = this.rows.find((row) => row.id === mediaId);
    return found ? { ...found } : null;
  }

  public async createMediaFile(input: CreateMediaFileInput): Promise<MediaFileRecord> {
    const now = new Date().toISOString();
    const record: MediaFileRecord = {
      id: String(this.nextId++),
      filename: input.filename,
      path: input.path,
      mimeType: input.mimeType,
      mediaType: inferMediaType(input.mimeType),
      duration: input.duration ?? null,
      createdAt: now
    };

    this.rows = [...this.rows, record];

    return { ...record };
  }

  public async deleteMediaFile(mediaId: string): Promise<boolean | null> {
    if (!/^[1-9]\d*$/.test(mediaId)) {
      return null;
    }

    const next = this.rows.filter((row) => row.id !== mediaId);

    if (next.length === this.rows.length) {
      return false;
    }

    this.rows = next;
    return true;
  }
}

export const createMediaStore = (db: AppDatabase): MediaStore => {
  return new DatabaseMediaStore(db);
};

export const createInMemoryMediaStore = (): MediaStore => {
  return new InMemoryMediaStore();
};
