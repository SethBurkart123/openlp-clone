import { Hono } from "hono";
import type { AddServiceItemInput, CreateServiceInput, ReorderServiceItemsInput, ServiceStore } from "./store";

const isObjectRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null;
};

const parseString = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const parseThemeId = (value: unknown): string | null => {
  if (value === null || value === undefined) {
    return null;
  }

  const parsed = parseString(value);

  if (!parsed || !/^[1-9]\d*$/.test(parsed)) {
    return null;
  }

  return parsed;
};

const parseThemeUpdateInput = (value: unknown): { themeId: string | null } | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  if (!Object.hasOwn(value, "themeId")) {
    return null;
  }

  if (value.themeId === null) {
    return { themeId: null };
  }

  const themeId = parseThemeId(value.themeId);

  if (!themeId) {
    return null;
  }

  return { themeId };
};

const parseCreateServiceInput = (value: unknown): CreateServiceInput | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const name = parseString(value.name);

  if (!name) {
    return null;
  }

  return { name };
};

const parseAddServiceItemInput = (value: unknown): AddServiceItemInput | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const pluginType = parseString(value.pluginType);
  const contentId = parseString(value.contentId);

  if (!pluginType || !contentId) {
    return null;
  }

  if (value.themeId === undefined) {
    return {
      pluginType,
      contentId
    };
  }

  if (value.themeId === null) {
    return {
      pluginType,
      contentId,
      themeId: null
    };
  }

  const themeId = parseThemeId(value.themeId);

  if (!themeId) {
    return null;
  }

  return {
    pluginType,
    contentId,
    themeId
  };
};

const parseReorderInput = (value: unknown): ReorderServiceItemsInput | null => {
  if (!isObjectRecord(value) || !Array.isArray(value.itemIds)) {
    return null;
  }

  const itemIds = value.itemIds
    .map((itemId) => parseString(itemId))
    .filter((itemId): itemId is string => itemId !== null);

  if (itemIds.length !== value.itemIds.length || itemIds.length === 0) {
    return null;
  }

  if (new Set(itemIds).size !== itemIds.length) {
    return null;
  }

  return { itemIds };
};

const parseIdParam = (value: string): string | null => {
  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }

  return value;
};

const parsePositiveIntegerQuery = (value: string | undefined): number | null => {
  if (!value) {
    return null;
  }

  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const parsed = Number.parseInt(value, 10);

  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};


export interface CreateServiceRoutesOptions {
  serviceStore: ServiceStore;
}

export const createServiceRoutes = (options: CreateServiceRoutesOptions): Hono => {
  const app = new Hono();

  app.post("/", async (c) => {
    const payload = await c.req.json();
    const input = parseCreateServiceInput(payload);

    if (!input) {
      return c.json({ error: "Invalid service payload" }, 400);
    }

    const created = await options.serviceStore.createService(input);
    c.header("x-service-id", created.id);
    c.header("x-service-name", created.name);
    c.header("x-service-created-at", created.createdAt);
    c.header("x-service-updated-at", created.updatedAt);
    return c.json(created, 201);
  });

  app.get("/", async (c) => {
    const limitQuery = c.req.query("limit");
    const limit = parsePositiveIntegerQuery(limitQuery);

    if (limitQuery !== undefined && limit === null) {
      return c.json({ error: "Invalid limit query parameter" }, 400);
    }

    const services = await options.serviceStore.listServices(limit ?? undefined);
    return c.json({ services });
  });

  app.get("/latest", async (c) => {
    const latest = await options.serviceStore.getLatestService();

    if (!latest) {
      return c.json({ error: "No services found" }, 404);
    }

    return c.json(latest);
  });

  app.get("/:id", async (c) => {
    const serviceId = parseIdParam(c.req.param("id"));

    if (!serviceId) {
      return c.json({ error: "Invalid service id" }, 400);
    }

    const service = await options.serviceStore.getServiceById(serviceId);

    if (!service) {
      return c.json({ error: "Service not found" }, 404);
    }

    return c.json(service);
  });

  app.post("/:id/items", async (c) => {
    const serviceId = parseIdParam(c.req.param("id"));

    if (!serviceId) {
      return c.json({ error: "Invalid service id" }, 400);
    }

    const payload = await c.req.json();
    const input = parseAddServiceItemInput(payload);

    if (!input) {
      return c.json({ error: "Invalid service item payload" }, 400);
    }

    const created = await options.serviceStore.addServiceItem(serviceId, input);

    if (!created) {
      return c.json({ error: "Service not found" }, 404);
    }

    return c.json(created, 201);
  });

  app.delete("/:id/items/:itemId", async (c) => {
    const serviceId = parseIdParam(c.req.param("id"));
    const itemId = parseIdParam(c.req.param("itemId"));

    if (!serviceId || !itemId) {
      return c.json({ error: "Invalid service or item id" }, 400);
    }

    const removed = await options.serviceStore.removeServiceItem(serviceId, itemId);

    if (removed === null) {
      return c.json({ error: "Service not found" }, 404);
    }

    if (!removed) {
      return c.json({ error: "Service item not found" }, 404);
    }

    return c.json({ ok: true, removedItemId: itemId });
  });

  app.put("/:id/items/:itemId/theme", async (c) => {
    const serviceId = parseIdParam(c.req.param("id"));
    const itemId = parseIdParam(c.req.param("itemId"));

    if (!serviceId || !itemId) {
      return c.json({ error: "Invalid service or item id" }, 400);
    }

    const payload = await c.req.json();
    const input = parseThemeUpdateInput(payload);

    if (!input) {
      return c.json({ error: "Invalid theme update payload" }, 400);
    }

    const updated = await options.serviceStore.updateServiceItemTheme(serviceId, itemId, input.themeId);

    if (!updated) {
      return c.json({ error: "Service or item not found" }, 404);
    }

    return c.json(updated);
  });

  app.put("/:id/items/reorder", async (c) => {
    const serviceId = parseIdParam(c.req.param("id"));

    if (!serviceId) {
      return c.json({ error: "Invalid service id" }, 400);
    }

    const payload = await c.req.json();
    const input = parseReorderInput(payload);

    if (!input) {
      return c.json({ error: "Invalid reorder payload" }, 400);
    }

    const reordered = await options.serviceStore.reorderServiceItems(serviceId, input);

    if (!reordered) {
      return c.json({ error: "Service reorder failed" }, 400);
    }

    return c.json({ items: reordered });
  });

  return app;
};
