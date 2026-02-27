import { Hono } from "hono";
import {
  TransitionType,
  type MediaPlaybackStatePayload,
  type SyncTypedMessage,
  type TransitionType as TransitionTypeValue
} from "@worship-presenter/core";
import type { LiveEngine } from "./live-engine";
import type { WebSocketSyncEngine } from "../websocket/sync-engine";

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

const parseMediaId = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();

  if (/^[1-9]\d*$/.test(trimmed)) {
    return trimmed;
  }

  const prefixed = trimmed.match(/^media:(\d+)$/);

  if (prefixed?.[1]) {
    return prefixed[1];
  }

  return null;
};

const parseMediaIdPayload = (value: unknown): { mediaId: string } | null => {
  if (!isObjectRecord(value)) {
    return null;
  }

  const mediaId = parseMediaId(value.mediaId);

  if (!mediaId) {
    return null;
  }

  return { mediaId };
};

const createMediaTransportMessage = <
  TType extends "live:media:play" | "live:media:pause" | "live:media:stop"
>(
  type: TType,
  payload: MediaPlaybackStatePayload
): SyncTypedMessage<TType> => ({
  type,
  payload
});

export interface CreateLiveRoutesOptions {
  liveEngine: LiveEngine;
  syncEngine: WebSocketSyncEngine;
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

  app.post("/media/play", async (c) => {
    const payload = parseMediaIdPayload(await c.req.json().catch(() => null));

    if (!payload) {
      return c.json({ error: "Invalid media play payload" }, 400);
    }

    try {
      const state = await options.liveEngine.setMediaPlaybackState({
        mediaId: payload.mediaId,
        playbackState: "playing",
        updatedAt: new Date().toISOString()
      });

      options.syncEngine.broadcast(
        createMediaTransportMessage("live:media:play", state.mediaPlaybackState),
        "display"
      );

      return c.json({
        ok: true,
        mediaPlaybackState: state.mediaPlaybackState,
        state
      });
    } catch (error) {
      return c.json({ error: error instanceof Error ? error.message : "Failed to play media" }, 400);
    }
  });

  app.post("/media/pause", async (c) => {
    const payload = await c.req.json().catch(() => ({}));

    if (!isObjectRecord(payload)) {
      return c.json({ error: "Invalid media pause payload" }, 400);
    }

    const parsed = Object.hasOwn(payload, "mediaId") ? parseMediaId(payload.mediaId) : null;

    if (Object.hasOwn(payload, "mediaId") && parsed === null) {
      return c.json({ error: "Invalid media pause payload" }, 400);
    }

    try {
      const state = await options.liveEngine.setMediaPlaybackState({
        mediaId: parsed ?? options.liveEngine.getMediaPlaybackState().mediaId,
        playbackState: "paused",
        updatedAt: new Date().toISOString()
      });

      options.syncEngine.broadcast(
        createMediaTransportMessage("live:media:pause", state.mediaPlaybackState),
        "display"
      );

      return c.json({
        ok: true,
        mediaPlaybackState: state.mediaPlaybackState,
        state
      });
    } catch (error) {
      return c.json({ error: error instanceof Error ? error.message : "Failed to pause media" }, 400);
    }
  });

  app.post("/media/stop", async (c) => {
    const payload = await c.req.json().catch(() => ({}));

    if (!isObjectRecord(payload)) {
      return c.json({ error: "Invalid media stop payload" }, 400);
    }

    if (Object.hasOwn(payload, "mediaId") && payload.mediaId !== null) {
      const mediaId = parseMediaId(payload.mediaId);

      if (mediaId === null) {
        return c.json({ error: "Invalid media stop payload" }, 400);
      }
    }

    try {
      const state = await options.liveEngine.setMediaPlaybackState({
        mediaId: null,
        playbackState: "stopped",
        updatedAt: new Date().toISOString()
      });

      options.syncEngine.broadcast(
        createMediaTransportMessage("live:media:stop", state.mediaPlaybackState),
        "display"
      );

      return c.json({
        ok: true,
        mediaPlaybackState: state.mediaPlaybackState,
        state
      });
    } catch (error) {
      return c.json({ error: error instanceof Error ? error.message : "Failed to stop media" }, 400);
    }
  });

  return app;
};
