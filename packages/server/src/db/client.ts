import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "./schema";

const createDrizzle = (sqlite: Database) => drizzle(sqlite, { schema });

export type AppDatabase = ReturnType<typeof createDrizzle>;

export interface DatabaseConnection {
  db: AppDatabase;
  sqlite: Database;
  path: string;
}

export const createDatabaseConnection = (databasePath: string): DatabaseConnection => {
  mkdirSync(dirname(databasePath), { recursive: true });

  const sqlite = new Database(databasePath);
  sqlite.exec("PRAGMA foreign_keys = ON;");
  sqlite.exec("PRAGMA journal_mode = WAL;");

  return {
    db: createDrizzle(sqlite),
    sqlite,
    path: databasePath
  };
};

export const closeDatabaseConnection = (connection: DatabaseConnection): void => {
  connection.sqlite.close();
};
