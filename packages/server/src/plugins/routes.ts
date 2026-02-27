import { Hono } from "hono";
import type { Plugin } from "@worship-presenter/core";
import type { PluginManager } from "../plugin-manager";
import { createCustomSlidesRoutes } from "./custom-slides-routes";
import type { CustomSlidesStore } from "./custom-slides-store";

interface PluginSummary {
  id: string;
  name: string;
  version: string;
  label: string;
  description?: string;
}

const toLabel = (pluginName: string): string => {
  return pluginName
    .split(/[-_\s]+/)
    .filter((segment) => segment.length > 0)
    .map((segment) => {
      const [firstCharacter = "", ...rest] = segment;
      return firstCharacter.toUpperCase() + rest.join("");
    })
    .join(" ");
};

const toPluginSummary = (plugin: Plugin): PluginSummary => {
  return {
    id: plugin.name,
    name: plugin.name,
    version: plugin.version,
    label: toLabel(plugin.name)
  };
};

export interface CreatePluginRoutesOptions {
  pluginManager: Pick<PluginManager, "getPlugins">;
  customSlidesStore?: CustomSlidesStore;
}

export const createPluginRoutes = (options: CreatePluginRoutesOptions): Hono => {
  const app = new Hono();

  app.get("/", (c) => {
    const plugins = options.pluginManager.getPlugins().map((plugin) => toPluginSummary(plugin));
    return c.json({ plugins });
  });

  if (options.customSlidesStore) {
    app.route(
      "/custom-slides",
      createCustomSlidesRoutes({
        customSlidesStore: options.customSlidesStore
      })
    );
  }

  return app;
};
