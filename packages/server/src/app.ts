import { Hono } from "hono";
import { upgradeWebSocket } from "hono/bun";
import { TransitionType, type ConnectionType, type Plugin } from "@worship-presenter/core";
import { customSlidesPlugin } from "@worship-presenter/plugin-custom-slides";
import { songsPlugin } from "@worship-presenter/plugin-songs";
import { imagesPlugin } from "@worship-presenter/plugin-images";
import { mediaPlugin } from "@worship-presenter/plugin-media";
import { PluginManager } from "./plugin-manager";
import { createPluginRoutes } from "./plugins/routes";
import { createDisplayRoutes } from "./display/routes";
import { createIdleLiveState, WebSocketSyncEngine } from "./websocket/sync-engine";
import { createThemeRoutes } from "./themes/routes";
import { createInMemoryThemeStore, createThemeEngine, type ThemeStore } from "./themes/store";
import { createServiceRoutes } from "./services/routes";
import { createInMemoryServiceStore, type ServiceStore } from "./services/store";
import { createLiveEngine, type LiveEngine } from "./live/live-engine";
import { createLiveRoutes } from "./live/routes";
import { createInMemoryCustomSlidesStore, type CustomSlidesStore } from "./plugins/custom-slides-store";
import { createInMemorySongsStore, type SongsStore } from "./plugins/songs-store";

const isConnectionType = (value: string | undefined): value is ConnectionType => {
  return value === "display" || value === "control";
};

const getConnectionType = (typeValue: string | null | undefined): ConnectionType => {
  return typeValue && isConnectionType(typeValue) ? typeValue : "display";
};

const extractClientId = (value: string | null | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
};

const parseConnectionMeta = (url: URL): { connectionType: ConnectionType; requestedClientId?: string } => {
  const connectionType = getConnectionType(url.searchParams.get("type"));
  const requestedClientId = extractClientId(url.searchParams.get("clientId"));

  return requestedClientId ? { connectionType, requestedClientId } : { connectionType };
};

interface PluginRegistry {
  hasPlugin(pluginName: string): boolean;
  loadPlugins(plugins: Plugin[]): Promise<void>;
  getPlugins: PluginManager["getPlugins"];
  getSlideResolver: PluginManager["getSlideResolver"];
  resolveSlides: PluginManager["resolveSlides"];
}

export interface CreateAppOptions {
  syncEngine?: WebSocketSyncEngine;
  themeStore?: ThemeStore;
  pluginManager?: PluginRegistry;
  serviceStore?: ServiceStore;
  liveEngine?: LiveEngine;
  customSlidesStore?: CustomSlidesStore;
  songsStore?: SongsStore;
  servicesDirectory?: string | undefined;
}

const defaultPlugins = [customSlidesPlugin, songsPlugin, imagesPlugin, mediaPlugin];

const loadDefaultPlugins = async (pluginManager: PluginRegistry): Promise<void> => {
  const pluginsToLoad = defaultPlugins.filter((plugin) => !pluginManager.hasPlugin(plugin.name));

  if (pluginsToLoad.length === 0) {
    return;
  }

  await pluginManager.loadPlugins(pluginsToLoad);
};

export const createApp = (options: CreateAppOptions = {}) => {
  const syncEngine = options.syncEngine ?? new WebSocketSyncEngine();
  const themeStore = options.themeStore ?? createInMemoryThemeStore();

  const serviceStore = options.serviceStore ?? createInMemoryServiceStore();
  const customSlidesStore = options.customSlidesStore ?? createInMemoryCustomSlidesStore();
  const songsStore = options.songsStore ?? createInMemorySongsStore();

  const pluginManager =
    options.pluginManager ??
    new PluginManager({
      db: {},
      themeEngine: createThemeEngine(themeStore)
    });

  const liveEngine =
    options.liveEngine ??
    createLiveEngine({
      serviceStore,
      themeStore,
      pluginManager,
      customSlidesStore,
      syncEngine
    });

  syncEngine.setLiveState(createIdleLiveState());

  const app = new Hono();

  app.get("/health", (c) => {
    return c.json({ ok: true });
  });

  app.route("/api/themes", createThemeRoutes(themeStore));
  app.route(
    "/api/plugins",
    createPluginRoutes({
      pluginManager,
      customSlidesStore,
      songsStore
    })
  );
  app.route(
    "/api/services",
    createServiceRoutes({
      serviceStore,
      customSlidesStore,
      songsStore,
      pluginManager,
      themeStore,
      servicesDirectory: options.servicesDirectory
    })
  );
  app.route("/api/live", createLiveRoutes({ liveEngine }));
  app.put("/api/settings/transition", async (c) => {
    const payload = await c.req.json().catch(() => null);

    if (typeof payload !== "object" || payload === null) {
      return c.json({ error: "Invalid transition payload" }, 400);
    }

    const rawTransitionType = (payload as { transitionType?: unknown }).transitionType;

    const transitionType =
      rawTransitionType === TransitionType.Cut ||
      rawTransitionType === TransitionType.Fade ||
      rawTransitionType === TransitionType.SlideLeft ||
      rawTransitionType === TransitionType.SlideRight
        ? rawTransitionType
        : null;

    if (!transitionType) {
      return c.json({ error: "Invalid transition payload" }, 400);
    }

    const state = liveEngine.setTransition({ transitionType });
    return c.json({
      transitionType: state.transitionType,
      transitionDurationMs: state.transitionDurationMs,
      updatedAt: state.updatedAt
    });
  });
  app.route("/display", createDisplayRoutes());

  app.get(
    "/ws",
    upgradeWebSocket((c) => {
      const url = new URL(c.req.url);
      const connectionMeta = parseConnectionMeta(url);

      return {
        onOpen(_event, ws) {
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
    themeStore,
    serviceStore,
    customSlidesStore,
    songsStore,
    liveEngine,
    pluginManager,
    loadDefaultPlugins: () => loadDefaultPlugins(pluginManager)
  };
};

const defaultAppInstance = createApp();
await defaultAppInstance.loadDefaultPlugins();

export const app = defaultAppInstance.app;
export const websocketSyncEngine = defaultAppInstance.syncEngine;

