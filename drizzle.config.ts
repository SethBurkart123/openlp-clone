import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./packages/server/src/db/schema.ts",
  out: "./packages/server/drizzle",
  dbCredentials: {
    url: "./data/app.sqlite"
  },
  strict: true,
  verbose: true
});
