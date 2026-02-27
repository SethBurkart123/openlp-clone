import { Hono } from "hono";
import { upgradeWebSocket } from "hono/bun";
import type { ConnectionType } from "@worship-presenter/core";
import { createIdleLiveState, WebSocketSyncEngine } from "./websocket/sync-engine";
import { createThemeRoutes } from "./themes/routes";
import { createInMemoryThemeStore, type ThemeStore } from "./themes/store";

const isConnectionType = (value: string | undefined): value is ConnectionType => {
  return value === "display" || value === "control";
};

const getConnectionType = (typeValue: string | undefined): ConnectionType => {
  return isConnectionType(typeValue) ? typeValue : "display";
};

const extractClientId = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
};

export interface CreateAppOptions {
  syncEngine?: WebSocketSyncEngine;
  themeStore?: ThemeStore;
}

export const createApp = (options: CreateAppOptions = {}) => {
  const syncEngine = options.syncEngine ?? new WebSocketSyncEngine();
  const themeStore = options.themeStore ?? createInMemoryThemeStore();

  syncEngine.setLiveState(createIdleLiveState());

  const app = new Hono();

  app.get("/health", (c) => {
    return c.json({ ok: true });
  });

  app.route("/api/themes", createThemeRoutes(themeStore));

  app.get(
    "/ws",
    upgradeWebSocket((c) => {
      const connectionType = getConnectionType(c.req.header("x-connection-type"));
      const requestedClientId = extractClientId(c.req.header("x-client-id"));

      return {
        onOpen(_event, ws) {
          const connectionMeta = requestedClientId
            ? {
                connectionType,
                requestedClientId
              }
            : {
                connectionType
              };

          syncEngine.handleOpen(ws, connectionMeta);
        },
        onMessage(event, ws) {
          const incoming = event.data;

          if (incoming instanceof Blob) {
            void incoming.arrayBuffer().then((buffer) => {
              syncEngine.handleMessage(ws, buffer);
            });
            return;
          }

          syncEngine.handleMessage(ws, incoming);
        },
        onClose(_event, ws) {
          syncEngine.handleClose(ws);
        }
      };
    })
  );

  return {
    app,
    syncEngine,
    themeStore
  };
};

const defaultAppInstance = createApp();

export const app = defaultAppInstance.app;
export const websocketSyncEngine = defaultAppInstance.syncEngine;

