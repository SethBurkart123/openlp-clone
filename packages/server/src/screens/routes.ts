import { Hono } from "hono";
import type { ViewTemplateRegistry } from "../view-template-registry";
import type { WebSocketSyncEngine } from "../websocket/sync-engine";

const isObjectRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null;
};

const parseScreenId = (value: string): string | null => {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const parseString = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const parseTemplatePayload = (value: unknown): { assignedTemplate: string } | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const assignedTemplate = parseString(value.assignedTemplate);

  if (!assignedTemplate) {
    return null;
  }

  return { assignedTemplate };
};

const parseNamePayload = (value: unknown): { screenName: string } | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const screenName = parseString(value.screenName);

  if (!screenName) {
    return null;
  }

  return { screenName };
};

export interface CreateScreenRoutesOptions {
  syncEngine: Pick<WebSocketSyncEngine, "getScreens" | "updateScreenTemplate" | "updateScreenName">;
  viewTemplateRegistry: Pick<ViewTemplateRegistry, "hasTemplate">;
}

export const createScreenRoutes = (options: CreateScreenRoutesOptions): Hono => {
  const app = new Hono();

  app.get("/", (c) => {
    const screens = options.syncEngine
      .getScreens()
      .sort((left, right) => left.screenName.localeCompare(right.screenName, undefined, { sensitivity: "base" }));

    return c.json({ screens });
  });

  app.put("/:id/template", async (c) => {
    const screenId = parseScreenId(c.req.param("id"));

    if (!screenId) {
      return c.json({ error: "Invalid screen id" }, 400);
    }

    const payload = parseTemplatePayload(await c.req.json().catch(() => null));

    if (!payload) {
      return c.json({ error: "Invalid template payload" }, 400);
    }

    if (!options.viewTemplateRegistry.hasTemplate(payload.assignedTemplate)) {
      return c.json({ error: "Unknown template" }, 400);
    }

    const updated = options.syncEngine.updateScreenTemplate(screenId, payload.assignedTemplate);

    if (!updated) {
      return c.json({ error: "Screen not found" }, 404);
    }

    return c.json(updated);
  });

  app.put("/:id/name", async (c) => {
    const screenId = parseScreenId(c.req.param("id"));

    if (!screenId) {
      return c.json({ error: "Invalid screen id" }, 400);
    }

    const payload = parseNamePayload(await c.req.json().catch(() => null));

    if (!payload) {
      return c.json({ error: "Invalid name payload" }, 400);
    }

    const updated = options.syncEngine.updateScreenName(screenId, payload.screenName);

    if (!updated) {
      return c.json({ error: "Screen not found" }, 404);
    }

    return c.json(updated);
  });

  return app;
};
