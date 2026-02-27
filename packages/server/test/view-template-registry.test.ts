import { describe, expect, test } from "bun:test";
import { createViewTemplateRegistry } from "../src/view-template-registry";

describe("view template registry", () => {
  test("includes built-in templates with stable metadata", () => {
    const registry = createViewTemplateRegistry({
      getViewTemplates: () => []
    });

    const templates = registry.getTemplateSummaries();

    expect(templates).toHaveLength(3);
    expect(templates.map((template) => template.id)).toEqual([
      "main-projector",
      "stage-monitor",
      "lyrics-only"
    ]);

    expect(registry.hasTemplate("main-projector")).toBe(true);
    expect(registry.hasTemplate(" stage-monitor ")).toBe(true);
    expect(registry.hasTemplate("unknown-template")).toBe(false);
  });

  test("plugin templates override built-ins and are discoverable", () => {
    const registry = createViewTemplateRegistry({
      getViewTemplates: () => [
        {
          pluginName: "plugin-demo",
          template: {
            id: "stage-monitor",
            name: "Plugin Stage",
            previewHtml: "<div>plugin-preview</div>",
            render: () => "<div>plugin-rendered</div>"
          }
        },
        {
          pluginName: "plugin-demo",
          template: {
            id: "custom-template",
            name: "Custom Template",
            render: () => "<div>custom</div>"
          }
        }
      ]
    });

    const overridden = registry.getTemplate("stage-monitor");
    const custom = registry.getTemplate("custom-template");

    expect(overridden?.name).toBe("Plugin Stage");
    expect(custom?.name).toBe("Custom Template");

    const summaryIds = registry.getTemplateSummaries().map((template) => template.id);
    expect(summaryIds).toContain("custom-template");
    expect(summaryIds.filter((id) => id === "stage-monitor")).toHaveLength(1);
  });

  test("renders template html with context", () => {
    const registry = createViewTemplateRegistry({
      getViewTemplates: () => []
    });

    const template = registry.getTemplate("stage-monitor");

    if (!template) {
      throw new Error("Expected stage-monitor template");
    }

    const html = template.render(
      {
        text: "Current line",
        content: {
          sectionLabel: "Verse 2"
        }
      },
      {
        nextSlide: {
          text: "Next line"
        },
        liveState: {
          state: "live",
          blanked: false,
          slide: {
            text: "Current line"
          }
        },
        screenId: "display-stage",
        screenName: "Stage Right"
      }
    );

    expect(html).toContain("Current line");
    expect(html).toContain("Next line");
    expect(html).toContain("Verse 2");
    expect(html).toContain("Stage Right");
  });
});
