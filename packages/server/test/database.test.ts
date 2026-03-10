import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { eq } from "drizzle-orm";
import type { BackgroundGradient } from "@worship-presenter/core";
import { themes } from "../src/db/schema";
import { createDatabaseConnection, closeDatabaseConnection } from "../src/db/client";
import { DEFAULT_DB_PATH, DEFAULT_MIGRATIONS_FOLDER, initializeDatabase, resolveRuntimePaths, runMigrations } from "../src/db/migrate";

const testArtifacts: Array<{ dir: string; close: () => void }> = [];

const createTempDbPath = () => {
  const dir = mkdtempSync(join(tmpdir(), "wp-plugin-db-"));
  const dbPath = join(dir, "app.sqlite");
  return { dir, dbPath };
};

afterEach(() => {
  for (const artifact of testArtifacts.splice(0, testArtifacts.length)) {
    artifact.close();
    rmSync(artifact.dir, { recursive: true, force: true });
  }
});

describe("database migrations and CRUD", () => {
  test("runtime path resolution stays anchored to the package root from src and dist urls", () => {
    const sourceModuleUrl = pathToFileURL(join(import.meta.dir, "../src/db/migrate.ts")).href;
    const distModuleUrl = pathToFileURL(join(import.meta.dir, "../dist/src/db/migrate.js")).href;

    const sourcePaths = resolveRuntimePaths(sourceModuleUrl);
    const distPaths = resolveRuntimePaths(distModuleUrl);

    expect(sourcePaths.databasePath).toBe(DEFAULT_DB_PATH);
    expect(sourcePaths.migrationsFolder).toBe(DEFAULT_MIGRATIONS_FOLDER);
    expect(existsSync(sourcePaths.migrationsFolder)).toBe(true);
    expect(distPaths.packageRoot).toBe(sourcePaths.packageRoot);
    expect(distPaths.repoRoot).toBe(sourcePaths.repoRoot);
    expect(distPaths.databasePath).toBe(sourcePaths.databasePath);
    expect(distPaths.migrationsFolder).toBe(sourcePaths.migrationsFolder);
  });

  test("initializeDatabase creates sqlite file and themes table", () => {
    const { dir, dbPath } = createTempDbPath();
    const connection = initializeDatabase(dbPath);

    testArtifacts.push({
      dir,
      close: () => connection.sqlite.close()
    });

    expect(existsSync(dbPath)).toBe(true);

    const themeTable = connection.sqlite
      .query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'themes'")
      .get() as { name: string } | null;

    expect(themeTable?.name).toBe("themes");
  });

  test("initializeDatabase enables SQLite foreign key enforcement", () => {
    const { dir, dbPath } = createTempDbPath();
    const connection = initializeDatabase(dbPath);

    testArtifacts.push({
      dir,
      close: () => connection.sqlite.close()
    });

    const pragma = connection.sqlite.query("PRAGMA foreign_keys;").get() as { foreign_keys: number } | null;

    expect(pragma?.foreign_keys).toBe(1);
  });

  test("runMigrations is idempotent", () => {
    const { dir, dbPath } = createTempDbPath();
    const connection = createDatabaseConnection(dbPath);
    let closed = false;

    testArtifacts.push({
      dir,
      close: () => {
        if (!closed) {
          connection.sqlite.close();
        }
      }
    });

    runMigrations(connection);
    runMigrations(connection);

    const themeTable = connection.sqlite
      .query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'themes'")
      .get() as { name: string } | null;

    expect(themeTable?.name).toBe("themes");

    closeDatabaseConnection(connection);
    closed = true;
  });

  test("supports insert and select for themes", () => {
    const { dir, dbPath } = createTempDbPath();
    const connection = initializeDatabase(dbPath);

    testArtifacts.push({
      dir,
      close: () => connection.sqlite.close()
    });

    const gradient: BackgroundGradient = {
      type: "linear",
      colors: ["#111111", "#333333"],
      angle: 45
    };

    connection.db
      .insert(themes)
      .values({
        name: "Sunday Morning",
        backgroundType: "gradient",
        backgroundColor: null,
        backgroundGradient: gradient,
        backgroundImage: null,
        fontFamily: "Inter",
        fontSize: 56,
        fontColor: "#ffffff",
        textAlign: "center",
        isDefault: false
      })
      .run();

    const row = connection.db.select().from(themes).where(eq(themes.name, "Sunday Morning")).get();

    expect(row).toBeDefined();

    if (!row) {
      throw new Error("Expected inserted theme row to exist");
    }

    expect(row.name).toBe("Sunday Morning");
    expect(row.backgroundType).toBe("gradient");
    expect(row.backgroundGradient).toEqual(gradient);
    expect(row.fontSize).toBe(56);
  });

  test("supports update and delete for themes", () => {
    const { dir, dbPath } = createTempDbPath();
    const connection = initializeDatabase(dbPath);

    testArtifacts.push({
      dir,
      close: () => connection.sqlite.close()
    });

    connection.db
      .insert(themes)
      .values({
        name: "Youth Night",
        backgroundType: "solid",
        backgroundColor: "#101820",
        backgroundGradient: null,
        backgroundImage: null,
        fontFamily: "Arial",
        fontSize: 42,
        fontColor: "#f0f0f0",
        textAlign: "left",
        isDefault: false
      })
      .run();

    const insertedTheme = connection.db.select().from(themes).where(eq(themes.name, "Youth Night")).get();

    if (!insertedTheme) {
      throw new Error("Expected inserted Youth Night theme to exist");
    }

    connection.db
      .update(themes)
      .set({
        fontSize: 48,
        textAlign: "right",
        isDefault: true
      })
      .where(eq(themes.id, insertedTheme.id))
      .run();

    const updated = connection.db.select().from(themes).where(eq(themes.id, insertedTheme.id)).get();

    expect(updated?.fontSize).toBe(48);
    expect(updated?.textAlign).toBe("right");
    expect(updated?.isDefault).toBe(true);

    connection.db.delete(themes).where(eq(themes.id, insertedTheme.id)).run();

    const removed = connection.db.select().from(themes).where(eq(themes.id, insertedTheme.id)).get();
    expect(removed).toBeUndefined();
  });

  test("closeDatabaseConnection closes ad-hoc connections", () => {
    const { dir, dbPath } = createTempDbPath();
    const connection = createDatabaseConnection(dbPath);

    runMigrations(connection);
    closeDatabaseConnection(connection);

    testArtifacts.push({
      dir,
      close: () => {
        // connection already closed above
      }
    });

    expect(existsSync(dbPath)).toBe(true);

    expect(() => {
      connection.sqlite.query("SELECT 1").get();
    }).toThrow();
  });
});
