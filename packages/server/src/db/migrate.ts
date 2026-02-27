import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { createDatabaseConnection, type DatabaseConnection } from "./client";

const defaultDbPath = fileURLToPath(new URL("../../../../data/app.sqlite", import.meta.url));
const defaultMigrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));

export const DEFAULT_DB_PATH = defaultDbPath;
export const DEFAULT_MIGRATIONS_FOLDER = defaultMigrationsFolder;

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
