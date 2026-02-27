import { app } from "./app";
import { initializeDatabase } from "./db/migrate";
import { websocket } from "hono/bun";

const port = Number(Bun.env.PORT ?? 4100);
const databaseConnection = initializeDatabase();

Bun.serve({
  port,
  fetch: app.fetch,
  websocket
});

console.log(`@worship-presenter/server listening on http://localhost:${port}`);

const shutdown = () => {
  databaseConnection.sqlite.close();
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
