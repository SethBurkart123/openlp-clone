import { websocket } from "hono/bun";
import { createApp } from "./app";
import { initializeDatabase } from "./db/migrate";
import { PluginManager } from "./plugin-manager";
import { createThemeEngine, createThemeStore } from "./themes/store";
import { createServiceStore } from "./services/store";
import { createScreenStore } from "./screens/store";
import { createCustomSlidesStore } from "./plugins/custom-slides-store";
import { createSongsStore } from "./plugins/songs-store";
import { createImagesStore } from "./plugins/images-store";
import { createMediaStore } from "./plugins/media-store";

const port = Number(Bun.env.PORT ?? 4100);
const databaseConnection = initializeDatabase();
const themeStore = createThemeStore(databaseConnection.db);
await themeStore.ensureDefaultTheme();

const pluginManager = new PluginManager({
  db: databaseConnection.db,
  themeEngine: createThemeEngine(themeStore)
});

const { app, loadDefaultPlugins } = createApp({
  themeStore,
  screenStore: createScreenStore(databaseConnection.db),
  serviceStore: createServiceStore(databaseConnection.db),
  customSlidesStore: createCustomSlidesStore(databaseConnection.db),
  songsStore: createSongsStore(databaseConnection.db),
  imagesStore: createImagesStore(databaseConnection.db),
  mediaStore: createMediaStore(databaseConnection.db),
  pluginManager
});

await loadDefaultPlugins();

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
