import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { createDatabaseConnection, type DatabaseConnection } from "./client";

const findPackageRoot = (moduleUrl: string): string => {
  let currentDir = dirname(fileURLToPath(moduleUrl));

  while (!existsSync(join(currentDir, "package.json"))) {
    const parentDir = dirname(currentDir);

    if (parentDir === currentDir) {
      throw new Error(`Unable to resolve package root from ${moduleUrl}`);
    }

    currentDir = parentDir;
  }

  return currentDir;
};

export const resolveRuntimePaths = (moduleUrl: string) => {
  const packageRoot = findPackageRoot(moduleUrl);
  const repoRoot = resolve(packageRoot, "..", "..");

  return {
    packageRoot,
    repoRoot,
    databasePath: join(repoRoot, "data", "app.sqlite"),
    migrationsFolder: join(packageRoot, "drizzle")
  };
};

const runtimePaths = resolveRuntimePaths(import.meta.url);

export const DEFAULT_DB_PATH = runtimePaths.databasePath;
export const DEFAULT_MIGRATIONS_FOLDER = runtimePaths.migrationsFolder;

export const runMigrations = (
  connection: DatabaseConnection,
  migrationsFolder: string = DEFAULT_MIGRATIONS_FOLDER
): void => {
  migrate(connection.db, { migrationsFolder });
};

export const initializeDatabase = (
  databasePath: string = DEFAULT_DB_PATH,
  migrationsFolder: string = DEFAULT_MIGRATIONS_FOLDER
): DatabaseConnection => {
  const connection = createDatabaseConnection(databasePath);
  runMigrations(connection, migrationsFolder);
  return connection;
};

if (import.meta.main) {
  try {
    const connection = initializeDatabase();
    connection.sqlite.close();
    console.log(`Database migrated at ${connection.path}`);
  } catch (error) {
    console.error("Failed to run database migrations", error);
    process.exit(1);
  }
}
