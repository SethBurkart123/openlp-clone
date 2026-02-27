import { asc, eq, inArray, sql } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import { customSlideSets, customSlides } from "../db/schema";

export interface CustomSlideRecord {
  id: string;
  setId: string;
  text: string;
  order: number;
}

export interface CustomSlideSetSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  slideCount: number;
}

export interface CustomSlideSetRecord {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  slides: CustomSlideRecord[];
}

export interface CreateCustomSlideSetInput {
  title: string;
  slides: Array<{ text: string }>;
}

export interface UpdateCustomSlideSetInput {
  title: string;
  slides: Array<{ text: string }>;
}

export interface CustomSlidesStore {
  listSlideSets(): Promise<CustomSlideSetSummary[]>;
  getSlideSetById(setId: string): Promise<CustomSlideSetRecord | null>;
  createSlideSet(input: CreateCustomSlideSetInput): Promise<CustomSlideSetRecord>;
  updateSlideSet(setId: string, input: UpdateCustomSlideSetInput): Promise<CustomSlideSetRecord | null>;
  deleteSlideSet(setId: string): Promise<boolean | null>;
}

const parseId = (value: string): number | null => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const toIsoString = (value: number | null): string => {
  if (!value) {
    return new Date(0).toISOString();
  }

  return new Date(value).toISOString();
};

const toSlideRecord = (row: typeof customSlides.$inferSelect): CustomSlideRecord => {
  return {
    id: String(row.id),
    setId: String(row.setId),
    text: row.text,
    order: row.order
  };
};

const normalizeSlides = (slides: Array<{ text: string }>): Array<{ text: string; order: number }> => {
  return slides.map((slide, index) => ({
    text: slide.text,
    order: index
  }));
};

const toSlideSetRecord = (
  setRow: typeof customSlideSets.$inferSelect,
  slides: typeof customSlides.$inferSelect[]
): CustomSlideSetRecord => {
  return {
    id: String(setRow.id),
    title: setRow.title,
    createdAt: toIsoString(setRow.createdAt),
    updatedAt: toIsoString(setRow.updatedAt),
    slides: slides
      .slice()
      .sort((left, right) => left.order - right.order || left.id - right.id)
      .map((row) => toSlideRecord(row))
  };
};

export class DatabaseCustomSlidesStore implements CustomSlidesStore {
  private readonly db: AppDatabase;

  public constructor(db: AppDatabase) {
    this.db = db;
  }

  public async listSlideSets(): Promise<CustomSlideSetSummary[]> {
    const sets = this.db.select().from(customSlideSets).orderBy(asc(customSlideSets.updatedAt), asc(customSlideSets.id)).all();

    if (sets.length === 0) {
      return [];
    }

    const setIds = sets.map((setRow) => setRow.id);
    const slideCounts = this.db
      .select({
        setId: customSlides.setId,
        slideCount: sql<number>`count(*)`
      })
      .from(customSlides)
      .where(inArray(customSlides.setId, setIds))
      .groupBy(customSlides.setId)
      .all();

    const countBySetId = new Map(slideCounts.map((entry) => [entry.setId, entry.slideCount]));

    return sets
      .slice()
      .sort((left, right) => right.updatedAt - left.updatedAt || right.id - left.id)
      .map((setRow) => ({
        id: String(setRow.id),
        title: setRow.title,
        createdAt: toIsoString(setRow.createdAt),
        updatedAt: toIsoString(setRow.updatedAt),
        slideCount: countBySetId.get(setRow.id) ?? 0
      }));
  }

  public async getSlideSetById(setId: string): Promise<CustomSlideSetRecord | null> {
    const parsedId = parseId(setId);

    if (!parsedId) {
      return null;
    }

    const setRow = this.db.select().from(customSlideSets).where(eq(customSlideSets.id, parsedId)).get();

    if (!setRow) {
      return null;
    }

    const slides = this.db
      .select()
      .from(customSlides)
      .where(eq(customSlides.setId, parsedId))
      .orderBy(asc(customSlides.order), asc(customSlides.id))
      .all();

    return toSlideSetRecord(setRow, slides);
  }

  public async createSlideSet(input: CreateCustomSlideSetInput): Promise<CustomSlideSetRecord> {
    this.db.insert(customSlideSets).values({ title: input.title }).run();

    const setRow = this.db.select().from(customSlideSets).orderBy(asc(customSlideSets.id)).all().at(-1);

    if (!setRow) {
      throw new Error("Failed to create custom slide set");
    }

    const slidesToCreate = normalizeSlides(input.slides);

    if (slidesToCreate.length > 0) {
      this.db
        .insert(customSlides)
        .values(
          slidesToCreate.map((slide) => ({
            setId: setRow.id,
            text: slide.text,
            order: slide.order
          }))
        )
        .run();
    }

    const createdSlides = this.db
      .select()
      .from(customSlides)
      .where(eq(customSlides.setId, setRow.id))
      .orderBy(asc(customSlides.order), asc(customSlides.id))
      .all();

    return toSlideSetRecord(setRow, createdSlides);
  }

  public async updateSlideSet(setId: string, input: UpdateCustomSlideSetInput): Promise<CustomSlideSetRecord | null> {
    const parsedId = parseId(setId);

    if (!parsedId) {
      return null;
    }

    const existing = this.db.select().from(customSlideSets).where(eq(customSlideSets.id, parsedId)).get();

    if (!existing) {
      return null;
    }

    this.db
      .update(customSlideSets)
      .set({
        title: input.title,
        updatedAt: sql`(unixepoch() * 1000)`
      })
      .where(eq(customSlideSets.id, parsedId))
      .run();

    this.db.delete(customSlides).where(eq(customSlides.setId, parsedId)).run();

    const slidesToCreate = normalizeSlides(input.slides);

    if (slidesToCreate.length > 0) {
      this.db
        .insert(customSlides)
        .values(
          slidesToCreate.map((slide) => ({
            setId: parsedId,
            text: slide.text,
            order: slide.order
          }))
        )
        .run();
    }

    const setRow = this.db.select().from(customSlideSets).where(eq(customSlideSets.id, parsedId)).get();

    if (!setRow) {
      throw new Error("Updated slide set is unavailable");
    }

    const updatedSlides = this.db
      .select()
      .from(customSlides)
      .where(eq(customSlides.setId, parsedId))
      .orderBy(asc(customSlides.order), asc(customSlides.id))
      .all();

    return toSlideSetRecord(setRow, updatedSlides);
  }

  public async deleteSlideSet(setId: string): Promise<boolean | null> {
    const parsedId = parseId(setId);

    if (!parsedId) {
      return null;
    }

    const existing = this.db.select({ id: customSlideSets.id }).from(customSlideSets).where(eq(customSlideSets.id, parsedId)).get();

    if (!existing) {
      return false;
    }

    this.db.delete(customSlideSets).where(eq(customSlideSets.id, parsedId)).run();

    return true;
  }
}

export class InMemoryCustomSlidesStore implements CustomSlidesStore {
  private sets: CustomSlideSetRecord[] = [];
  private nextSetId = 1;
  private nextSlideId = 1;

  public async listSlideSets(): Promise<CustomSlideSetSummary[]> {
    return this.sets
      .slice()
      .sort(
        (left, right) =>
          right.updatedAt.localeCompare(left.updatedAt) || Number.parseInt(right.id, 10) - Number.parseInt(left.id, 10)
      )
      .map((setRecord) => ({
        id: setRecord.id,
        title: setRecord.title,
        createdAt: setRecord.createdAt,
        updatedAt: setRecord.updatedAt,
        slideCount: setRecord.slides.length
      }));
  }

  public async getSlideSetById(setId: string): Promise<CustomSlideSetRecord | null> {
    const found = this.sets.find((entry) => entry.id === setId);

    if (!found) {
      return null;
    }

    return {
      ...found,
      slides: found.slides.map((slide) => ({ ...slide }))
    };
  }

  public async createSlideSet(input: CreateCustomSlideSetInput): Promise<CustomSlideSetRecord> {
    const now = new Date().toISOString();
    const setId = String(this.nextSetId++);

    const slides = input.slides.map((slide, index) => ({
      id: String(this.nextSlideId++),
      setId,
      text: slide.text,
      order: index
    }));

    const created: CustomSlideSetRecord = {
      id: setId,
      title: input.title,
      createdAt: now,
      updatedAt: now,
      slides
    };

    this.sets.push(created);

    return {
      ...created,
      slides: created.slides.map((slide) => ({ ...slide }))
    };
  }

  public async updateSlideSet(setId: string, input: UpdateCustomSlideSetInput): Promise<CustomSlideSetRecord | null> {
    const index = this.sets.findIndex((entry) => entry.id === setId);

    if (index < 0) {
      return null;
    }

    const existing = this.sets[index];

    if (!existing) {
      return null;
    }

    const updatedSlides = input.slides.map((slide, slideIndex) => ({
      id: String(this.nextSlideId++),
      setId,
      text: slide.text,
      order: slideIndex
    }));

    const updated: CustomSlideSetRecord = {
      ...existing,
      title: input.title,
      updatedAt: new Date().toISOString(),
      slides: updatedSlides
    };

    this.sets[index] = updated;

    return {
      ...updated,
      slides: updated.slides.map((slide) => ({ ...slide }))
    };
  }

  public async deleteSlideSet(setId: string): Promise<boolean | null> {
    const before = this.sets.length;
    this.sets = this.sets.filter((entry) => entry.id !== setId);

    if (this.sets.length === before) {
      return false;
    }

    return true;
  }
}

export const createCustomSlidesStore = (db: AppDatabase): CustomSlidesStore => {
  return new DatabaseCustomSlidesStore(db);
};

export const createInMemoryCustomSlidesStore = (): CustomSlidesStore => {
  return new InMemoryCustomSlidesStore();
};
