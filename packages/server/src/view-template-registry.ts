import { Hono } from "hono";
import type { ViewTemplate, ViewTemplateRenderContext } from "@worship-presenter/core";
import type { PluginManager } from "./plugin-manager";
import { builtInViewTemplates } from "./view-templates";

export interface ViewTemplateSummary {
  id: string;
  name: string;
  description?: string;
  previewHtml?: string;
}

export interface ViewTemplateRegistry {
  hasTemplate(templateId: string): boolean;
  getTemplate(templateId: string): ViewTemplate | null;
  getTemplates(): ViewTemplate[];
  getTemplateSummaries(): ViewTemplateSummary[];
}

const normalizeTemplateId = (value: string): string => value.trim();

const createTemplateMap = (pluginManager: Pick<PluginManager, "getViewTemplates">): Map<string, ViewTemplate> => {
  const templatesById = new Map<string, ViewTemplate>();

  for (const template of builtInViewTemplates) {
    templatesById.set(template.id, template);
  }

  for (const registered of pluginManager.getViewTemplates()) {
    templatesById.set(registered.template.id, registered.template);
  }

  return templatesById;
};

export const createViewTemplateRegistry = (
  pluginManager: Pick<PluginManager, "getViewTemplates">
): ViewTemplateRegistry => {
  const getTemplateMap = (): Map<string, ViewTemplate> => createTemplateMap(pluginManager);

  return {
    hasTemplate(templateId: string): boolean {
      const normalized = normalizeTemplateId(templateId);

      if (normalized.length === 0) {
        return false;
      }

      return getTemplateMap().has(normalized);
    },

    getTemplate(templateId: string): ViewTemplate | null {
      const normalized = normalizeTemplateId(templateId);

      if (normalized.length === 0) {
        return null;
      }

      return getTemplateMap().get(normalized) ?? null;
    },

    getTemplates(): ViewTemplate[] {
      return [...getTemplateMap().values()];
    },

    getTemplateSummaries(): ViewTemplateSummary[] {
      return [...getTemplateMap().values()].map((template) => ({
        id: template.id,
        name: template.name,
        ...(template.description ? { description: template.description } : {}),
        ...(template.previewHtml ? { previewHtml: template.previewHtml } : {})
      }));
    }
  };
};

export interface CreateViewTemplateRoutesOptions {
  registry: ViewTemplateRegistry;
}

export const createViewTemplateRoutes = (options: CreateViewTemplateRoutesOptions): Hono => {
  const app = new Hono();

  app.get("/", (c) => {
    return c.json({
      templates: options.registry.getTemplateSummaries()
    });
  });

  return app;
};

export const renderSlideWithTemplate = (
  template: ViewTemplate,
  slideData: unknown,
  context: ViewTemplateRenderContext
): string => {
  return template.render(slideData, context);
};
