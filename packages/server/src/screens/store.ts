import { desc, eq } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import { screens } from "../db/schema";

export interface PersistedScreenRecord {
  screenId: string;
  screenName: string;
  assignedTemplate: string;
  displayNumber: number;
}

export interface ScreenStore {
  getScreen(screenId: string): PersistedScreenRecord | null;
  saveScreen(screen: PersistedScreenRecord): PersistedScreenRecord;
  getNextDisplayNumber(): number;
}

const toPersistedScreenRecord = (row: typeof screens.$inferSelect): PersistedScreenRecord => {
  return {
    screenId: row.screenId,
    screenName: row.screenName,
    assignedTemplate: row.assignedTemplate,
    displayNumber: row.displayNumber
  };
};

export class DatabaseScreenStore implements ScreenStore {
  private readonly db: AppDatabase;

  public constructor(db: AppDatabase) {
    this.db = db;
  }

  public getScreen(screenId: string): PersistedScreenRecord | null {
    const row = this.db.select().from(screens).where(eq(screens.screenId, screenId)).get();
    return row ? toPersistedScreenRecord(row) : null;
  }

  public saveScreen(screen: PersistedScreenRecord): PersistedScreenRecord {
    const existing = this.db.select({ screenId: screens.screenId }).from(screens).where(eq(screens.screenId, screen.screenId)).get();

    if (existing) {
      this.db
        .update(screens)
        .set({
          screenName: screen.screenName,
          assignedTemplate: screen.assignedTemplate,
          displayNumber: screen.displayNumber
        })
        .where(eq(screens.screenId, screen.screenId))
        .run();
    } else {
      this.db.insert(screens).values(screen).run();
    }

    return { ...screen };
  }

  public getNextDisplayNumber(): number {
    const latest = this.db.select().from(screens).orderBy(desc(screens.displayNumber)).limit(1).get();
    return (latest?.displayNumber ?? 0) + 1;
  }
}

export class InMemoryScreenStore implements ScreenStore {
  private readonly screens = new Map<string, PersistedScreenRecord>();
  private nextDisplayNumber = 1;

  public getScreen(screenId: string): PersistedScreenRecord | null {
    const screen = this.screens.get(screenId);
    return screen ? { ...screen } : null;
  }

  public saveScreen(screen: PersistedScreenRecord): PersistedScreenRecord {
    this.screens.set(screen.screenId, { ...screen });
    this.nextDisplayNumber = Math.max(this.nextDisplayNumber, screen.displayNumber + 1);
    return { ...screen };
  }

  public getNextDisplayNumber(): number {
    return this.nextDisplayNumber;
  }
}

export const createScreenStore = (db: AppDatabase): ScreenStore => {
  return new DatabaseScreenStore(db);
};

export const createInMemoryScreenStore = (): ScreenStore => {
  return new InMemoryScreenStore();
};
