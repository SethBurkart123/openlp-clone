import { app } from "./app";

const port = Number(Bun.env.PORT ?? 4100);

Bun.serve({
  port,
  fetch: app.fetch
});

console.log(`@worship-presenter/server listening on http://localhost:${port}`);
