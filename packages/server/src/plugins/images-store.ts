import { asc, eq, inArray } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import { imageGroups, images } from "../db/schema";

export interface ImageGroupRecord {
  id: string;
  name: string;
  createdAt: string;
}

export interface ImageRecord {
  id: string;
  filename: string;
  path: string;
  groupId: string | null;
  createdAt: string;
}

export interface ImageSummary extends ImageRecord {
  groupName: string | null;
}

export interface CreateImageGroupInput {
  name: string;
}

export interface CreateImageInput {
  filename: string;
  path: string;
  groupId?: string | null;
}

export interface ImagesStore {
  listImages(): Promise<ImageSummary[]>;
  getImageById(imageId: string): Promise<ImageRecord | null>;
  createImage(input: CreateImageInput): Promise<ImageRecord>;
  deleteImage(imageId: string): Promise<boolean | null>;
  listGroups(): Promise<ImageGroupRecord[]>;
  getGroupById(groupId: string): Promise<ImageGroupRecord | null>;
  createGroup(input: CreateImageGroupInput): Promise<ImageGroupRecord>;
  assignImageToGroup(imageId: string, groupId: string | null): Promise<ImageRecord | null>;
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

const toImageRecord = (row: typeof images.$inferSelect): ImageRecord => {
  return {
    id: String(row.id),
    filename: row.filename,
    path: row.path,
    groupId: row.groupId ? String(row.groupId) : null,
    createdAt: toIsoString(row.createdAt)
  };
};

const toImageGroupRecord = (row: typeof imageGroups.$inferSelect): ImageGroupRecord => {
  return {
    id: String(row.id),
    name: row.name,
    createdAt: toIsoString(row.createdAt)
  };
};

export class DatabaseImagesStore implements ImagesStore {
  private readonly db: AppDatabase;

  public constructor(db: AppDatabase) {
    this.db = db;
  }

  public async listImages(): Promise<ImageSummary[]> {
    const imageRows = this.db.select().from(images).orderBy(asc(images.createdAt), asc(images.id)).all();

    if (imageRows.length === 0) {
      return [];
    }

    const groupIds = [...new Set(imageRows.map((row) => row.groupId).filter((groupId): groupId is number => groupId !== null))];

    const groups =
      groupIds.length > 0
        ? this.db
            .select()
            .from(imageGroups)
            .where(inArray(imageGroups.id, groupIds))
            .all()
        : [];

    const groupNameById = new Map(groups.map((group) => [group.id, group.name]));

    return imageRows
      .slice()
      .sort((left, right) => right.createdAt - left.createdAt || right.id - left.id)
      .map((row) => ({
        ...toImageRecord(row),
        groupName: row.groupId ? (groupNameById.get(row.groupId) ?? null) : null
      }));
  }

  public async getImageById(imageId: string): Promise<ImageRecord | null> {
    const parsedId = parseId(imageId);

    if (!parsedId) {
      return null;
    }

    const imageRow = this.db.select().from(images).where(eq(images.id, parsedId)).get();

    return imageRow ? toImageRecord(imageRow) : null;
  }

  public async createImage(input: CreateImageInput): Promise<ImageRecord> {
    const parsedGroupId = input.groupId ? parseId(input.groupId) : null;

    if (input.groupId && !parsedGroupId) {
      throw new Error("Invalid image group id");
    }

    if (parsedGroupId) {
      const existingGroup = this.db
        .select({ id: imageGroups.id })
        .from(imageGroups)
        .where(eq(imageGroups.id, parsedGroupId))
        .get();

      if (!existingGroup) {
        throw new Error("Image group not found");
      }
    }

    this.db
      .insert(images)
      .values({
        filename: input.filename,
        path: input.path,
        groupId: parsedGroupId
      })
      .run();

    const created = this.db.select().from(images).orderBy(asc(images.id)).all().at(-1);

    if (!created) {
      throw new Error("Failed to create image record");
    }

    return toImageRecord(created);
  }

  public async deleteImage(imageId: string): Promise<boolean | null> {
    const parsedId = parseId(imageId);

    if (!parsedId) {
      return null;
    }

    const existing = this.db.select({ id: images.id }).from(images).where(eq(images.id, parsedId)).get();

    if (!existing) {
      return false;
    }

    this.db.delete(images).where(eq(images.id, parsedId)).run();

    return true;
  }

  public async listGroups(): Promise<ImageGroupRecord[]> {
    const groups = this.db.select().from(imageGroups).orderBy(asc(imageGroups.name), asc(imageGroups.id)).all();
    return groups.map((group) => toImageGroupRecord(group));
  }

  public async getGroupById(groupId: string): Promise<ImageGroupRecord | null> {
    const parsedId = parseId(groupId);

    if (!parsedId) {
      return null;
    }

    const group = this.db.select().from(imageGroups).where(eq(imageGroups.id, parsedId)).get();

    return group ? toImageGroupRecord(group) : null;
  }

  public async createGroup(input: CreateImageGroupInput): Promise<ImageGroupRecord> {
    this.db.insert(imageGroups).values({ name: input.name }).run();

    const created = this.db.select().from(imageGroups).orderBy(asc(imageGroups.id)).all().at(-1);

    if (!created) {
      throw new Error("Failed to create image group");
    }

    return toImageGroupRecord(created);
  }

  public async assignImageToGroup(imageId: string, groupId: string | null): Promise<ImageRecord | null> {
    const parsedImageId = parseId(imageId);

    if (!parsedImageId) {
      return null;
    }

    const imageRow = this.db.select().from(images).where(eq(images.id, parsedImageId)).get();

    if (!imageRow) {
      return null;
    }

    const parsedGroupId = groupId === null ? null : parseId(groupId);

    if (groupId !== null && !parsedGroupId) {
      return null;
    }

    if (parsedGroupId !== null) {
      const group = this.db.select({ id: imageGroups.id }).from(imageGroups).where(eq(imageGroups.id, parsedGroupId)).get();

      if (!group) {
        return null;
      }
    }

    this.db
      .update(images)
      .set({
        groupId: parsedGroupId
      })
      .where(eq(images.id, parsedImageId))
      .run();

    const updated = this.db.select().from(images).where(eq(images.id, parsedImageId)).get();

    return updated ? toImageRecord(updated) : null;
  }
}

export class InMemoryImagesStore implements ImagesStore {
  private groups: ImageGroupRecord[] = [];
  private images: ImageRecord[] = [];
  private nextGroupId = 1;
  private nextImageId = 1;

  public async listImages(): Promise<ImageSummary[]> {
    const groupNameById = new Map(this.groups.map((group) => [group.id, group.name]));

    return this.images
      .slice()
      .sort(
        (left, right) =>
          Date.parse(right.createdAt) - Date.parse(left.createdAt) || Number.parseInt(right.id, 10) - Number.parseInt(left.id, 10)
      )
      .map((image) => ({
        ...image,
        groupName: image.groupId ? (groupNameById.get(image.groupId) ?? null) : null
      }));
  }

  public async getImageById(imageId: string): Promise<ImageRecord | null> {
    const found = this.images.find((image) => image.id === imageId);

    return found ? { ...found } : null;
  }

  public async createImage(input: CreateImageInput): Promise<ImageRecord> {
    if (input.groupId !== undefined && input.groupId !== null) {
      const existingGroup = this.groups.find((group) => group.id === input.groupId);

      if (!existingGroup) {
        throw new Error("Image group not found");
      }
    }

    const createdAt = new Date().toISOString();
    const image: ImageRecord = {
      id: String(this.nextImageId++),
      filename: input.filename,
      path: input.path,
      groupId: input.groupId ?? null,
      createdAt
    };

    this.images = [...this.images, image];

    return { ...image };
  }

  public async deleteImage(imageId: string): Promise<boolean | null> {
    if (!/^[1-9]\d*$/.test(imageId)) {
      return null;
    }

    const next = this.images.filter((image) => image.id !== imageId);

    if (next.length === this.images.length) {
      return false;
    }

    this.images = next;
    return true;
  }

  public async listGroups(): Promise<ImageGroupRecord[]> {
    return this.groups
      .slice()
      .sort((left, right) => left.name.localeCompare(right.name) || Number.parseInt(left.id, 10) - Number.parseInt(right.id, 10))
      .map((group) => ({ ...group }));
  }

  public async getGroupById(groupId: string): Promise<ImageGroupRecord | null> {
    const found = this.groups.find((group) => group.id === groupId);

    return found ? { ...found } : null;
  }

  public async createGroup(input: CreateImageGroupInput): Promise<ImageGroupRecord> {
    const createdAt = new Date().toISOString();
    const group: ImageGroupRecord = {
      id: String(this.nextGroupId++),
      name: input.name,
      createdAt
    };

    this.groups = [...this.groups, group];

    return { ...group };
  }

  public async assignImageToGroup(imageId: string, groupId: string | null): Promise<ImageRecord | null> {
    const imageIndex = this.images.findIndex((image) => image.id === imageId);

    if (imageIndex < 0) {
      return null;
    }

    if (groupId !== null && !this.groups.some((group) => group.id === groupId)) {
      return null;
    }

    const updated: ImageRecord = {
      ...this.images[imageIndex]!,
      groupId
    };

    this.images = this.images.map((image, index) => (index === imageIndex ? updated : image));

    return { ...updated };
  }
}

export const createImagesStore = (db: AppDatabase): ImagesStore => {
  return new DatabaseImagesStore(db);
};

export const createInMemoryImagesStore = (): ImagesStore => {
  return new InMemoryImagesStore();
};
