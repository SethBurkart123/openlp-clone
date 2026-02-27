import { describe, expect, test } from "bun:test";
import { mediaPlugin } from "@worship-presenter/plugin-media";
import { createApp } from "../src/app";
import { PluginManager } from "../src/plugin-manager";
import { createInMemoryThemeStore, createThemeEngine } from "../src/themes/store";

describe("plugin routes", () => {
  test("GET /api/plugins returns active plugin metadata including media", async () => {
    const themeStore = createInMemoryThemeStore();
    await themeStore.ensureDefaultTheme();

    const pluginManager = new PluginManager({
      db: {},
      themeEngine: createThemeEngine(themeStore)
    });

    await pluginManager.registerPlugin(mediaPlugin);

    const { app } = createApp({
      themeStore,
      pluginManager
    });

    const response = await app.request("/api/plugins");
    expect(response.status).toBe(200);

    const payload = (await response.json()) as {
      plugins: Array<{ id: string; name: string; version: string; label: string }>;
    };

    expect(payload.plugins).toHaveLength(1);
    expect(payload.plugins[0]).toEqual({
      id: "media",
      name: "media",
      version: "0.1.0",
      label: "Media"
    });
  });
});
