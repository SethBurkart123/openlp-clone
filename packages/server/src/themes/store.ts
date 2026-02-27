import { asc, eq, inArray } from "drizzle-orm";
import {
  DefaultThemeEngine,
  createDefaultTheme,
  type BackgroundGradient,
  type TextAlign,
  type ThemeDefinition,
  type ThemeEngine
} from "@worship-presenter/core";
import type { AppDatabase } from "../db/client";
import { themes } from "../db/schema";

interface ThemeMutationBase {
  name: string;
  fontFamily: string;
  fontSize: number;
  fontColor: string;
  textAlign: TextAlign;
  isDefault: boolean;
}

export interface SolidThemeMutationInput extends ThemeMutationBase {
  backgroundType: "solid";
  backgroundColor: string;
}

export interface GradientThemeMutationInput extends ThemeMutationBase {
  backgroundType: "gradient";
  backgroundGradient: BackgroundGradient;
}

export interface ImageThemeMutationInput extends ThemeMutationBase {
  backgroundType: "image";
  backgroundImage: string;
}

export type ThemeMutationInput =
  | SolidThemeMutationInput
  | GradientThemeMutationInput
  | ImageThemeMutationInput;

export interface ThemeStore {
  ensureDefaultTheme(): Promise<void>;
  listThemes(): Promise<ThemeDefinition[]>;
  getThemeById(themeId: string): Promise<ThemeDefinition | null>;
  getDefaultTheme(): Promise<ThemeDefinition>;
  createTheme(input: ThemeMutationInput): Promise<ThemeDefinition>;
  updateTheme(themeId: string, input: ThemeMutationInput): Promise<ThemeDefinition | null>;
  deleteTheme(themeId: string): Promise<ThemeDefinition | null>;
}

const parseThemeId = (themeId: string): number | null => {
  if (!/^[0-9]+$/.test(themeId)) {
    return null;
  }

  const parsed = Number(themeId);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

const toThemeDefinition = (row: typeof themes.$inferSelect): ThemeDefinition => {
  const theme: ThemeDefinition = {
    id: String(row.id),
    name: row.name,
    backgroundType: row.backgroundType,
    fontFamily: row.fontFamily,
    fontSize: row.fontSize,
    fontColor: row.fontColor,
    textAlign: row.textAlign,
    isDefault: row.isDefault
  };

  if (row.backgroundType === "solid") {
    theme.backgroundColor = row.backgroundColor ?? "#000000";
  } else if (row.backgroundType === "gradient" && row.backgroundGradient) {
    theme.backgroundGradient = row.backgroundGradient;
  } else if (row.backgroundType === "image" && row.backgroundImage) {
    theme.backgroundImage = row.backgroundImage;
  }

  return theme;
};

const toDatabaseValues = (input: ThemeMutationInput) => {
  const shared = {
    name: input.name,
    backgroundType: input.backgroundType,
    fontFamily: input.fontFamily,
    fontSize: input.fontSize,
    fontColor: input.fontColor,
    textAlign: input.textAlign
  };

  if (input.backgroundType === "solid") {
    return {
      ...shared,
      backgroundColor: input.backgroundColor,
      backgroundGradient: null,
      backgroundImage: null
    };
  }

  if (input.backgroundType === "gradient") {
    return {
      ...shared,
      backgroundColor: null,
      backgroundGradient: input.backgroundGradient,
      backgroundImage: null
    };
  }

  return {
    ...shared,
    backgroundColor: null,
    backgroundGradient: null,
    backgroundImage: input.backgroundImage
  };
};

export class DatabaseThemeStore implements ThemeStore {
  private readonly db: AppDatabase;

  public constructor(db: AppDatabase) {
    this.db = db;
  }

  public async ensureDefaultTheme(): Promise<void> {
    const rows = this.db.select().from(themes).orderBy(asc(themes.id)).all();

    if (rows.length === 0) {
      this.seedDefaultTheme();
      return;
    }

    const defaultRows = rows.filter((row) => row.isDefault);

    if (defaultRows.length === 1) {
      return;
    }

    if (defaultRows.length === 0) {
      const firstTheme = rows[0];

      if (!firstTheme) {
        this.seedDefaultTheme();
        return;
      }

      this.db
        .update(themes)
        .set({ isDefault: true })
        .where(eq(themes.id, firstTheme.id))
        .run();

      return;
    }

    const [, ...duplicates] = defaultRows;

    if (duplicates.length === 0) {
      return;
    }

    this.db
      .update(themes)
      .set({ isDefault: false })
      .where(
        inArray(
          themes.id,
          duplicates.map((row) => row.id)
        )
      )
      .run();
  }

  public async listThemes(): Promise<ThemeDefinition[]> {
    await this.ensureDefaultTheme();

    return this.db
      .select()
      .from(themes)
      .orderBy(asc(themes.id))
      .all()
      .map((row) => toThemeDefinition(row));
  }

  public async getThemeById(themeId: string): Promise<ThemeDefinition | null> {
    const id = parseThemeId(themeId);

    if (!id) {
      return null;
    }

    const row = this.db.select().from(themes).where(eq(themes.id, id)).get();
    return row ? toThemeDefinition(row) : null;
  }

  public async getDefaultTheme(): Promise<ThemeDefinition> {
    await this.ensureDefaultTheme();

    const row = this.db.select().from(themes).where(eq(themes.isDefault, true)).orderBy(asc(themes.id)).get();

    if (row) {
      return toThemeDefinition(row);
    }

    this.seedDefaultTheme();

    const reseeded = this.db.select().from(themes).where(eq(themes.isDefault, true)).orderBy(asc(themes.id)).get();

    if (!reseeded) {
      throw new Error("Failed to seed default theme");
    }

    return toThemeDefinition(reseeded);
  }

  public async createTheme(input: ThemeMutationInput): Promise<ThemeDefinition> {
    await this.ensureDefaultTheme();

    if (input.isDefault) {
      this.db.update(themes).set({ isDefault: false }).run();
    }

    this.db
      .insert(themes)
      .values({
        ...toDatabaseValues(input),
        isDefault: input.isDefault
      })
      .run();

    const created = this.db.select().from(themes).orderBy(asc(themes.id)).all().at(-1);

    if (!created) {
      throw new Error("Failed to create theme");
    }

    await this.ensureDefaultTheme();

    const normalized = this.db.select().from(themes).where(eq(themes.id, created.id)).get();

    if (!normalized) {
      throw new Error("Failed to load created theme");
    }

    return toThemeDefinition(normalized);
  }

  public async updateTheme(themeId: string, input: ThemeMutationInput): Promise<ThemeDefinition | null> {
    const id = parseThemeId(themeId);

    if (!id) {
      return null;
    }

    const existing = this.db.select().from(themes).where(eq(themes.id, id)).get();

    if (!existing) {
      return null;
    }

    if (input.isDefault) {
      this.db.update(themes).set({ isDefault: false }).run();
    }

    this.db
      .update(themes)
      .set({
        ...toDatabaseValues(input),
        isDefault: input.isDefault
      })
      .where(eq(themes.id, id))
      .run();

    await this.ensureDefaultTheme();

    const updated = this.db.select().from(themes).where(eq(themes.id, id)).get();
    return updated ? toThemeDefinition(updated) : null;
  }

  public async deleteTheme(themeId: string): Promise<ThemeDefinition | null> {
    const id = parseThemeId(themeId);

    if (!id) {
      return null;
    }

    const existing = this.db.select().from(themes).where(eq(themes.id, id)).get();

    if (!existing) {
      return null;
    }

    this.db.delete(themes).where(eq(themes.id, id)).run();

    await this.ensureDefaultTheme();

    return toThemeDefinition(existing);
  }

  private seedDefaultTheme(): void {
    const seed = createDefaultTheme();

    this.db
      .insert(themes)
      .values({
        name: seed.name,
        backgroundType: seed.backgroundType,
        backgroundColor: seed.backgroundColor ?? "#000000",
        backgroundGradient: null,
        backgroundImage: null,
        fontFamily: seed.fontFamily,
        fontSize: seed.fontSize,
        fontColor: seed.fontColor,
        textAlign: seed.textAlign,
        isDefault: true
      })
      .run();
  }
}

export class InMemoryThemeStore implements ThemeStore {
  private themes: ThemeDefinition[] = [];
  private nextId = 1;

  public async ensureDefaultTheme(): Promise<void> {
    if (this.themes.length === 0) {
      const seeded = createDefaultTheme({ id: String(this.nextId) });
      this.themes = [seeded];
      this.nextId += 1;
      return;
    }

    const defaultThemes = this.themes.filter((theme) => theme.isDefault);

    if (defaultThemes.length === 1) {
      return;
    }

    if (defaultThemes.length === 0) {
      const firstTheme = this.themes[0];

      if (!firstTheme) {
        return;
      }

      this.themes[0] = {
        ...firstTheme,
        isDefault: true
      };
      return;
    }

    const keeperId = defaultThemes[0]?.id;
    this.themes = this.themes.map((theme) => ({
      ...theme,
      isDefault: theme.id === keeperId
    }));
  }

  public async listThemes(): Promise<ThemeDefinition[]> {
    await this.ensureDefaultTheme();
    return this.themes.map((theme) => ({ ...theme }));
  }

  public async getThemeById(themeId: string): Promise<ThemeDefinition | null> {
    const found = this.themes.find((theme) => theme.id === themeId);
    return found ? { ...found } : null;
  }

  public async getDefaultTheme(): Promise<ThemeDefinition> {
    await this.ensureDefaultTheme();

    const found = this.themes.find((theme) => theme.isDefault);

    if (!found) {
      throw new Error("Failed to resolve default theme");
    }

    return { ...found };
  }

  public async createTheme(input: ThemeMutationInput): Promise<ThemeDefinition> {
    await this.ensureDefaultTheme();

    const created = {
      ...input,
      id: String(this.nextId)
    };
    this.nextId += 1;

    if (created.isDefault) {
      this.themes = this.themes.map((theme) => ({ ...theme, isDefault: false }));
    }

    this.themes.push(created);

    await this.ensureDefaultTheme();

    return { ...created };
  }

  public async updateTheme(themeId: string, input: ThemeMutationInput): Promise<ThemeDefinition | null> {
    const index = this.themes.findIndex((theme) => theme.id === themeId);

    if (index < 0) {
      return null;
    }

    const updated = {
      ...input,
      id: themeId
    };

    if (updated.isDefault) {
      this.themes = this.themes.map((theme) => ({ ...theme, isDefault: false }));
    }

    this.themes[index] = updated;

    await this.ensureDefaultTheme();

    return { ...updated };
  }

  public async deleteTheme(themeId: string): Promise<ThemeDefinition | null> {
    const existing = this.themes.find((theme) => theme.id === themeId);

    if (!existing) {
      return null;
    }

    this.themes = this.themes.filter((theme) => theme.id !== themeId);

    await this.ensureDefaultTheme();

    return { ...existing };
  }
}

export const createThemeStore = (db: AppDatabase): ThemeStore => {
  return new DatabaseThemeStore(db);
};

export const createInMemoryThemeStore = (): ThemeStore => {
  return new InMemoryThemeStore();
};

export const createThemeEngine = (store: Pick<ThemeStore, "getThemeById" | "getDefaultTheme">): ThemeEngine => {
  return new DefaultThemeEngine({
    getThemeById: (themeId) => store.getThemeById(themeId),
    getDefaultTheme: () => store.getDefaultTheme()
  });
};
