import { describe, expect, test } from "bun:test";
import type {
  Plugin,
  PluginContext,
  Slide,
  SlideResolverRequest,
  ThemeDefinition,
  ThemeEngine,
  ViewTemplate
} from "@worship-presenter/core";
import { createDatabaseConnection } from "../src/db/client";
import { PluginManager } from "../src/plugin-manager";

const baseTheme: ThemeDefinition = {
  id: "default",
  name: "Default",
  backgroundType: "solid",
  backgroundColor: "#000000",
  fontFamily: "Inter",
  fontSize: 48,
  fontColor: "#ffffff",
  textAlign: "center",
  isDefault: true
};

describe("PluginManager", () => {
  test("context getDB returns provided database connection", async () => {
    const dbPath = `:memory:`;
    const connection = createDatabaseConnection(dbPath);

    const manager = new PluginManager({
      db: connection.db,
      themeEngine: {
        resolveTheme: async () => baseTheme
      }
    });

    let fromContext: unknown;

    const plugin: Plugin = {
      name: "db-context-plugin",
      version: "1.0.0",
      initialize(context) {
        fromContext = context.getDB();
      },
      destroy() {
        // no-op
      }
    };

    await manager.registerPlugin(plugin);

    expect(fromContext === connection.db).toBe(true);
    connection.sqlite.close();
  });

  test("registers a plugin and passes a valid PluginContext to initialize", async () => {
    const themeEngine: ThemeEngine = {
      resolveTheme: async () => baseTheme
    };
    const connection = createDatabaseConnection(":memory:");

    const manager = new PluginManager({ db: connection.db, themeEngine });

    let receivedContext: PluginContext | undefined;

    const plugin: Plugin = {
      name: "test-plugin",
      version: "1.0.0",
      initialize(context) {
        receivedContext = context;
      },
      destroy() {
        // no-op
      }
    };

    await manager.registerPlugin(plugin);

    expect(manager.hasPlugin("test-plugin")).toBe(true);
    expect(receivedContext).toBeDefined();

    const context = receivedContext as PluginContext;

    expect(typeof context.registerSlideType).toBe("function");
    expect(typeof context.registerSlideResolver).toBe("function");
    expect(typeof context.registerEditor).toBe("function");
    expect(typeof context.registerViewTemplate).toBe("function");
    expect(typeof context.getDB).toBe("function");
    expect(typeof context.getThemeEngine).toBe("function");
    expect(context.getDB() === connection.db).toBe(true);

    connection.sqlite.close();
  });

  test("tracks slide type, slide resolver, and editor registrations", async () => {
    const manager = new PluginManager({
      db: { driver: "sqlite" },
      themeEngine: {
        resolveTheme: async () => baseTheme
      }
    });

    const renderer = async (slide: Slide, theme: ThemeDefinition): Promise<string> => {
      return `<section style=\"color:${theme.fontColor}\">${String(slide.content)}</section>`;
    };

    const plugin: Plugin = {
      name: "custom-slides",
      version: "1.0.0",
      initialize(context) {
        context.registerSlideType(
          {
            id: "custom-slide",
            label: "Custom Slide",
            description: "Simple text slide"
          },
          renderer
        );
        context.registerSlideResolver("custom-slide", (request: SlideResolverRequest) => {
          return [
            {
              id: `${request.serviceId}:${request.serviceItemId}:0`,
              title: "Resolver Title",
              text: "Resolver text"
            }
          ];
        });
        context.registerEditor("custom-slide", {
          id: "custom-slide-editor",
          label: "Custom Slide Editor"
        });
        context.registerViewTemplate({
          id: "custom-stage",
          name: "Custom Stage",
          render: () => "<div>stage</div>"
        });
      },
      destroy() {
        // no-op
      }
    };

    await manager.registerPlugin(plugin);

    const slideType = manager.getSlideType("custom-slide");
    const editor = manager.getEditor("custom-slide");
    const viewTemplate = manager.getViewTemplate("custom-stage");

    expect(slideType?.type.label).toBe("Custom Slide");
    expect(slideType?.pluginName).toBe("custom-slides");
    expect(editor?.pluginName).toBe("custom-slides");
    expect(viewTemplate?.pluginName).toBe("custom-slides");
    expect(viewTemplate?.template.name).toBe("Custom Stage");
    const resolver = manager.getSlideResolver("custom-slide");
    expect(resolver?.pluginName).toBe("custom-slides");

    const resolvedSlides = await manager.resolveSlides({
      serviceId: "1",
      serviceItemId: "2",
      pluginType: "custom-slide",
      contentId: "content-1"
    });

    expect(resolvedSlides).toEqual([
      {
        id: "1:2:0",
        title: "Resolver Title",
        text: "Resolver text"
      }
    ]);

    const rendered = await slideType?.renderer(
      {
        id: "slide-1",
        pluginType: "custom-slide",
        content: "Hello"
      },
      baseTheme
    );

    expect(rendered).toContain("Hello");
  });

  test("rejects duplicate plugin names", async () => {
    const manager = new PluginManager({
      db: {},
      themeEngine: { resolveTheme: async () => baseTheme }
    });

    const pluginA: Plugin = {
      name: "duplicate-plugin",
      version: "1.0.0",
      initialize() {
        // no-op
      },
      destroy() {
        // no-op
      }
    };

    const pluginB: Plugin = {
      name: "duplicate-plugin",
      version: "2.0.0",
      initialize() {
        // no-op
      },
      destroy() {
        // no-op
      }
    };

    await manager.registerPlugin(pluginA);

    await expect(manager.registerPlugin(pluginB)).rejects.toThrow(
      "Plugin \"duplicate-plugin\" is already registered"
    );
  });

  test("rejects duplicate slide type registration", async () => {
    const manager = new PluginManager({
      db: {},
      themeEngine: { resolveTheme: async () => baseTheme }
    });

    const pluginA: Plugin = {
      name: "plugin-a",
      version: "1.0.0",
      initialize(context) {
        context.registerSlideType(
          {
            id: "announcement",
            label: "Announcement"
          },
          () => "<div>A</div>"
        );
      },
      destroy() {
        // no-op
      }
    };

    const pluginB: Plugin = {
      name: "plugin-b",
      version: "1.0.0",
      initialize(context) {
        context.registerSlideType(
          {
            id: "announcement",
            label: "Announcement Duplicate"
          },
          () => "<div>B</div>"
        );
      },
      destroy() {
        // no-op
      }
    };

    await manager.registerPlugin(pluginA);

    await expect(manager.registerPlugin(pluginB)).rejects.toThrow(
      "Slide type \"announcement\" is already registered"
    );
  });

  test("rejects duplicate slide resolver registration", async () => {
    const manager = new PluginManager({
      db: {},
      themeEngine: { resolveTheme: async () => baseTheme }
    });

    const pluginA: Plugin = {
      name: "plugin-a",
      version: "1.0.0",
      initialize(context) {
        context.registerSlideResolver("announcement", () => []);
      },
      destroy() {
        // no-op
      }
    };

    const pluginB: Plugin = {
      name: "plugin-b",
      version: "1.0.0",
      initialize(context) {
        context.registerSlideResolver("announcement", () => []);
      },
      destroy() {
        // no-op
      }
    };

    await manager.registerPlugin(pluginA);

    await expect(manager.registerPlugin(pluginB)).rejects.toThrow(
      "Slide resolver for type \"announcement\" is already registered"
    );
  });

  test("rejects duplicate view template registration", async () => {
    const manager = new PluginManager({
      db: {},
      themeEngine: { resolveTheme: async () => baseTheme }
    });

    const template: ViewTemplate = {
      id: "stage-monitor",
      name: "Stage Monitor",
      render: () => "<div>template</div>"
    };

    const pluginA: Plugin = {
      name: "plugin-a",
      version: "1.0.0",
      initialize(context) {
        context.registerViewTemplate(template);
      },
      destroy() {
        // no-op
      }
    };

    const pluginB: Plugin = {
      name: "plugin-b",
      version: "1.0.0",
      initialize(context) {
        context.registerViewTemplate(template);
      },
      destroy() {
        // no-op
      }
    };

    await manager.registerPlugin(pluginA);

    await expect(manager.registerPlugin(pluginB)).rejects.toThrow(
      'View template "stage-monitor" is already registered'
    );
  });

  test("calls destroy on unload and cleans up plugin resources", async () => {
    const manager = new PluginManager({
      db: {},
      themeEngine: { resolveTheme: async () => baseTheme }
    });

    let destroyCalled = 0;

    const plugin: Plugin = {
      name: "lifecycle-plugin",
      version: "1.0.0",
      initialize(context) {
        context.registerSlideType(
          {
            id: "lifecycle-slide",
            label: "Lifecycle"
          },
          () => "<div>Lifecycle</div>"
        );
        context.registerSlideResolver("lifecycle-slide", () => []);
        context.registerEditor("lifecycle-slide", {
          id: "lifecycle-editor",
          label: "Lifecycle Editor"
        });
        context.registerViewTemplate({
          id: "lifecycle-stage",
          name: "Lifecycle Stage",
          render: () => "<div>lifecycle</div>"
        });
      },
      destroy() {
        destroyCalled += 1;
      }
    };

    await manager.registerPlugin(plugin);

    expect(manager.getSlideType("lifecycle-slide")).toBeDefined();
    expect(manager.getSlideResolver("lifecycle-slide")).toBeDefined();
    expect(manager.getEditor("lifecycle-slide")).toBeDefined();
    expect(manager.getViewTemplate("lifecycle-stage")).toBeDefined();

    await manager.unloadPlugin("lifecycle-plugin");

    expect(destroyCalled).toBe(1);
    expect(manager.hasPlugin("lifecycle-plugin")).toBe(false);
    expect(manager.getSlideType("lifecycle-slide")).toBeUndefined();
    expect(manager.getSlideResolver("lifecycle-slide")).toBeUndefined();
    expect(manager.getEditor("lifecycle-slide")).toBeUndefined();
    expect(manager.getViewTemplate("lifecycle-stage")).toBeUndefined();
  });

  test("unloadAll destroys every registered plugin", async () => {
    const manager = new PluginManager({
      db: {},
      themeEngine: { resolveTheme: async () => baseTheme }
    });

    const destroyed: string[] = [];

    const pluginFactory = (name: string): Plugin => ({
      name,
      version: "1.0.0",
      initialize(context) {
        context.registerSlideType({ id: `${name}-slide`, label: name }, () => "<div />");
      },
      destroy() {
        destroyed.push(name);
      }
    });

    await manager.loadPlugins([pluginFactory("a"), pluginFactory("b")]);

    expect(manager.getPlugins()).toHaveLength(2);

    await manager.unloadAll();

    expect(manager.getPlugins()).toHaveLength(0);
    expect(new Set(destroyed)).toEqual(new Set(["a", "b"]));
  });
});
