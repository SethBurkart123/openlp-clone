import { describe, expect, test } from "bun:test";
import { createApp } from "../src/app";
import { createInMemoryThemeStore, createThemeEngine } from "../src/themes/store";
import { PluginManager } from "../src/plugin-manager";

describe("view template routes", () => {
  test("GET /api/view-templates returns built-in templates with previews", async () => {
    const themeStore = createInMemoryThemeStore();
    await themeStore.ensureDefaultTheme();

    const pluginManager = new PluginManager({
      db: {},
      themeEngine: createThemeEngine(themeStore)
    });

    const { app } = createApp({
      themeStore,
      pluginManager
    });

    const response = await app.request("/api/view-templates");
    expect(response.status).toBe(200);

    const payload = (await response.json()) as {
      templates: Array<{
        id: string;
        name: string;
        description?: string;
        previewHtml?: string;
      }>;
    };

    const templateIds = payload.templates.map((template) => template.id);

    expect(templateIds).toEqual(["main-projector", "stage-monitor", "lyrics-only"]);

    for (const template of payload.templates) {
      expect(template.name.length).toBeGreaterThan(0);
      expect((template.previewHtml ?? "").length).toBeGreaterThan(0);
    }
  });
});
