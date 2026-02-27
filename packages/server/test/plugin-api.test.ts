import { describe, expect, test } from "bun:test";
import { createApp } from "../src/app";
import { PluginManager } from "../src/plugin-manager";
import { createInMemoryThemeStore, createThemeEngine } from "../src/themes/store";
import { customSlidesPlugin } from "@worship-presenter/plugin-custom-slides";
import { songsPlugin } from "@worship-presenter/plugin-songs";

describe("plugin routes", () => {
  test("GET /api/plugins returns active plugin metadata", async () => {
    const themeStore = createInMemoryThemeStore();
    await themeStore.ensureDefaultTheme();

    const pluginManager = new PluginManager({
      db: {},
      themeEngine: createThemeEngine(themeStore)
    });

    await pluginManager.registerPlugin(customSlidesPlugin);
    await pluginManager.registerPlugin(songsPlugin);

    const { app } = createApp({
      themeStore,
      pluginManager
    });

    const response = await app.request("/api/plugins");
    expect(response.status).toBe(200);

    const payload = (await response.json()) as {
      plugins: Array<{ id: string; name: string; version: string; label: string }>;
    };

    expect(payload.plugins).toHaveLength(2);
    expect(payload.plugins[0]).toEqual({
      id: "custom-slides",
      name: "custom-slides",
      version: "0.1.0",
      label: "Custom Slides"
    });
    expect(payload.plugins[1]).toEqual({
      id: "songs",
      name: "songs",
      version: "0.1.0",
      label: "Songs"
    });
  });
});
