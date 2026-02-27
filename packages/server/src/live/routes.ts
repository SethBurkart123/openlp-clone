import { Hono } from "hono";
import { TransitionType, type TransitionType as TransitionTypeValue } from "@worship-presenter/core";
import type { LiveEngine } from "./live-engine";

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

const parseOptionalNumber = (value: unknown): number | null => {
  if (value === undefined) {
    return null;
  }

  if (typeof value === "number" && Number.isInteger(value) && value >= 0) {
    return value;
  }

  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number.parseInt(value, 10);
    if (Number.isInteger(parsed) && parsed >= 0) {
      return parsed;
    }
  }

  return null;
};

const parseGoPayload = (value: unknown): { serviceId: string; itemId?: string; itemIndex?: number } | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const serviceId = parseString(value.serviceId);

  if (!serviceId) {
    return null;
  }

  const itemId = parseString(value.itemId);
  const itemIndex = parseOptionalNumber(value.itemIndex);

  return {
    serviceId,
    ...(itemId ? { itemId } : {}),
    ...(itemIndex !== null ? { itemIndex } : {})
  };
};

const parseGotoPayload = (value: unknown): { serviceId?: string; itemId?: string; itemIndex?: number } | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const serviceId = parseString(value.serviceId);
  const itemId = parseString(value.itemId);
  const itemIndex = parseOptionalNumber(value.itemIndex);

  if (!serviceId && !itemId && itemIndex === null) {
    return null;
  }

  return {
    ...(serviceId ? { serviceId } : {}),
    ...(itemId ? { itemId } : {}),
    ...(itemIndex !== null ? { itemIndex } : {})
  };
};

const parseTransitionPayload = (value: unknown): { transitionType: TransitionTypeValue } | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const transitionType = value.transitionType;

  if (
    transitionType !== TransitionType.Cut &&
    transitionType !== TransitionType.Fade &&
    transitionType !== TransitionType.SlideLeft &&
    transitionType !== TransitionType.SlideRight
  ) {
    return null;
  }

  return { transitionType };
};

export interface CreateLiveRoutesOptions {
  liveEngine: LiveEngine;
}

export const createLiveRoutes = (options: CreateLiveRoutesOptions): Hono => {
  const app = new Hono();

  app.get("/state", (c) => {
    return c.json(options.liveEngine.getState());
  });

  app.post("/go", async (c) => {
    const payload = parseGoPayload(await c.req.json());

    if (!payload) {
      return c.json({ error: "Invalid live go payload" }, 400);
    }

    try {
      const state = await options.liveEngine.goLive(payload);
      return c.json(state);
    } catch (error) {
      return c.json({ error: error instanceof Error ? error.message : "Failed to go live" }, 400);
    }
  });

  app.post("/next", async (c) => {
    const state = await options.liveEngine.next();
    return c.json(state);
  });

  app.post("/prev", async (c) => {
    const state = await options.liveEngine.prev();
    return c.json(state);
  });

  app.post("/blank", async (c) => {
    const state = await options.liveEngine.blank();
    return c.json(state);
  });

  app.post("/goto", async (c) => {
    const payload = parseGotoPayload(await c.req.json());

    if (!payload) {
      return c.json({ error: "Invalid live goto payload" }, 400);
    }

    try {
      const state = await options.liveEngine.goto(payload);
      return c.json(state);
    } catch (error) {
      return c.json({ error: error instanceof Error ? error.message : "Failed to jump live item" }, 400);
    }
  });

  app.put("/settings/transition", async (c) => {
    const payload = parseTransitionPayload(await c.req.json().catch(() => null));

    if (!payload) {
      return c.json({ error: "Invalid transition payload" }, 400);
    }

    const state = options.liveEngine.setTransition(payload);
    return c.json({
      transitionType: state.transitionType,
      transitionDurationMs: state.transitionDurationMs,
      updatedAt: state.updatedAt
    });
  });

  return app;
};
