import { mkdirSync } from "node:fs";
import { join, resolve, sep } from "node:path";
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
import { createScreenRoutes } from "./screens/routes";
import { createInMemoryScreenStore, type ScreenStore } from "./screens/store";
import { createViewTemplateRegistry, createViewTemplateRoutes } from "./view-template-registry";
import { createInMemoryCustomSlidesStore, type CustomSlidesStore } from "./plugins/custom-slides-store";
import { createInMemorySongsStore, type SongsStore } from "./plugins/songs-store";
import { createInMemoryImagesStore, type ImagesStore } from "./plugins/images-store";
import { createInMemoryMediaStore, type MediaStore } from "./plugins/media-store";

const defaultPlugins = [customSlidesPlugin, songsPlugin, imagesPlugin, mediaPlugin];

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
  getViewTemplates: PluginManager["getViewTemplates"];
  resolveSlides: PluginManager["resolveSlides"];
}

export interface CreateAppOptions {
  syncEngine?: WebSocketSyncEngine;
  screenStore?: ScreenStore;
  themeStore?: ThemeStore;
  pluginManager?: PluginRegistry;
  serviceStore?: ServiceStore;
  liveEngine?: LiveEngine;
  customSlidesStore?: CustomSlidesStore;
  songsStore?: SongsStore;
  imagesStore?: ImagesStore;
  mediaStore?: MediaStore;
  servicesDirectory?: string | undefined;
  mediaRootDirectory?: string | undefined;
  imagesMediaDirectory?: string | undefined;
  mediaMediaDirectory?: string | undefined;
}

const defaultMediaRootDirectory = resolve(process.cwd(), "data", "media");
const mediaStaticBasePath = "/media";

const ensureWithinRoot = (targetPath: string, rootPath: string): boolean => {
  const normalizedRoot = rootPath.endsWith(sep) ? rootPath : `${rootPath}${sep}`;
  return targetPath === rootPath || targetPath.startsWith(normalizedRoot);
};

const resolveMediaStaticPath = (requestPath: string, rootDirectory: string): string | null => {
  if (!requestPath.startsWith(`${mediaStaticBasePath}/`)) {
    return null;
  }

  const relative = requestPath.slice(mediaStaticBasePath.length);
  const normalizedRelative = relative.replaceAll("\\", "/").replaceAll(/\/+/g, "/");

  if (normalizedRelative.includes("..")) {
    return null;
  }

  const target = resolve(rootDirectory, `.${normalizedRelative}`);

  if (!ensureWithinRoot(target, rootDirectory)) {
    return null;
  }

  return target;
};

const inferContentTypeFromPath = (path: string): string | null => {
  const lower = path.toLowerCase();

  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
    return "image/jpeg";
  }

  if (lower.endsWith(".png")) {
    return "image/png";
  }

  if (lower.endsWith(".gif")) {
    return "image/gif";
  }

  if (lower.endsWith(".webp")) {
    return "image/webp";
  }

  if (lower.endsWith(".svg")) {
    return "image/svg+xml";
  }

  if (lower.endsWith(".bmp")) {
    return "image/bmp";
  }

  if (lower.endsWith(".avif")) {
    return "image/avif";
  }

  if (lower.endsWith(".mp4")) {
    return "video/mp4";
  }

  if (lower.endsWith(".webm")) {
    return "video/webm";
  }

  if (lower.endsWith(".mov")) {
    return "video/quicktime";
  }

  if (lower.endsWith(".m4v")) {
    return "video/x-m4v";
  }

  if (lower.endsWith(".mp3")) {
    return "audio/mpeg";
  }

  if (lower.endsWith(".wav")) {
    return "audio/wav";
  }

  if (lower.endsWith(".ogg")) {
    return "audio/ogg";
  }

  if (lower.endsWith(".m4a")) {
    return "audio/mp4";
  }

  return null;
};

const loadDefaultPlugins = async (pluginManager: PluginRegistry): Promise<void> => {
  const pluginsToLoad = defaultPlugins.filter((plugin) => !pluginManager.hasPlugin(plugin.name));

  if (pluginsToLoad.length === 0) {
    return;
  }

  await pluginManager.loadPlugins(pluginsToLoad);
};

export const createApp = (options: CreateAppOptions = {}) => {
  const screenStore = options.screenStore ?? createInMemoryScreenStore();
  const syncEngine = options.syncEngine ?? new WebSocketSyncEngine({ screenStore });
  const themeStore = options.themeStore ?? createInMemoryThemeStore();

  const serviceStore = options.serviceStore ?? createInMemoryServiceStore();
  const customSlidesStore = options.customSlidesStore ?? createInMemoryCustomSlidesStore();
  const songsStore = options.songsStore ?? createInMemorySongsStore();
  const imagesStore = options.imagesStore ?? createInMemoryImagesStore();
  const mediaStore = options.mediaStore ?? createInMemoryMediaStore();
  const resolvedMediaRootDirectory = resolve(options.mediaRootDirectory ?? defaultMediaRootDirectory);
  const resolvedImagesMediaDirectory = resolve(options.imagesMediaDirectory ?? join(resolvedMediaRootDirectory, "images"));
  const resolvedMediaMediaDirectory = resolve(options.mediaMediaDirectory ?? join(resolvedMediaRootDirectory, "media"));

  mkdirSync(resolvedMediaRootDirectory, { recursive: true });
  mkdirSync(resolvedImagesMediaDirectory, { recursive: true });
  mkdirSync(resolvedMediaMediaDirectory, { recursive: true });

  const pluginManager =
    options.pluginManager ??
    new PluginManager({
      db: {},
      themeEngine: createThemeEngine(themeStore)
    });

  const viewTemplateRegistry = createViewTemplateRegistry(pluginManager);
  syncEngine.setTemplateRegistry(viewTemplateRegistry);

  const liveEngine =
    options.liveEngine ??
    createLiveEngine({
      serviceStore,
      themeStore,
      pluginManager,
      customSlidesStore,
      mediaStore,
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
      songsStore,
      imagesStore,
      mediaStore,
      imagesMediaDirectory: resolvedImagesMediaDirectory,
      mediaMediaDirectory: resolvedMediaMediaDirectory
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
  app.route("/api/live", createLiveRoutes({ liveEngine, syncEngine }));
  app.route("/api/screens", createScreenRoutes({ syncEngine, viewTemplateRegistry }));
  app.route("/api/view-templates", createViewTemplateRoutes({ registry: viewTemplateRegistry }));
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

  app.get(`${mediaStaticBasePath}/*`, async (c) => {
    const requestPath = c.req.path;
    const resolvedPath = resolveMediaStaticPath(requestPath, resolvedMediaRootDirectory);

    if (!resolvedPath) {
      return c.json({ error: "Invalid media path" }, 400);
    }

    const file = Bun.file(resolvedPath);

    if (!(await file.exists())) {
      return c.json({ error: "Media file not found" }, 404);
    }

    const headers = new Headers();
    const inferredContentType = inferContentTypeFromPath(resolvedPath);

    if (inferredContentType) {
      headers.set("content-type", inferredContentType);
    }

    headers.set("cache-control", "public, max-age=3600, immutable");

    return new Response(file, {
      headers
    });
  });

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
    imagesStore,
    mediaStore,
    liveEngine,
    pluginManager,
    loadDefaultPlugins: () => loadDefaultPlugins(pluginManager)
  };
};

const defaultAppInstance = createApp();
await defaultAppInstance.loadDefaultPlugins();

export const app = defaultAppInstance.app;
export const websocketSyncEngine = defaultAppInstance.syncEngine;

