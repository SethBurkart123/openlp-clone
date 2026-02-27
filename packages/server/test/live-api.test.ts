import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Hono } from "hono";
import type { SyncMessage } from "@worship-presenter/core";
import type { Plugin } from "@worship-presenter/core";
import { createApp } from "../src/app";
import { createViewTemplateRegistry } from "../src/view-template-registry";
import { WebSocketSyncEngine } from "../src/websocket/sync-engine";
import { closeDatabaseConnection } from "../src/db/client";
import { initializeDatabase } from "../src/db/migrate";
import { PluginManager } from "../src/plugin-manager";
import { createServiceStore } from "../src/services/store";
import { createThemeStore, createThemeEngine } from "../src/themes/store";
import { createCustomSlidesStore } from "../src/plugins/custom-slides-store";
import { createInMemoryMediaStore } from "../src/plugins/media-store";

interface TestArtifact {
  dir: string;
  close: () => void;
}

class TestSocket {
  public readonly messages: string[] = [];

  public readonly raw = {
    subscribe() {
      // no-op
    },
    unsubscribe() {
      // no-op
    }
  };

  public send(data: string | ArrayBuffer | Uint8Array): void {
    if (typeof data === "string") {
      this.messages.push(data);
      return;
    }

    const payload = data instanceof Uint8Array ? data : new Uint8Array(data);
    this.messages.push(new TextDecoder().decode(payload));
  }

  public close(): void {
    // no-op
  }
}

const findLatestMessage = <TPayload = unknown>(socket: TestSocket, type: string): TPayload | null => {
  const match = [...socket.messages]
    .map((message) => JSON.parse(message) as SyncMessage)
    .reverse()
    .find((message) => message.type === type);

  return (match?.payload as TPayload | undefined) ?? null;
};

const artifacts: TestArtifact[] = [];

const createLiveApiApp = async (): Promise<{
  app: ReturnType<typeof createApp>["app"];
  displaySocket: TestSocket;
}> => {
  const dir = mkdtempSync(join(tmpdir(), "wp-live-api-"));
  const dbPath = join(dir, "app.sqlite");

  const connection = initializeDatabase(dbPath);
  const themeStore = createThemeStore(connection.db);
  await themeStore.ensureDefaultTheme();

  const serviceStore = createServiceStore(connection.db);
  const customSlidesStore = createCustomSlidesStore(connection.db);
  const mediaStore = createInMemoryMediaStore();

  await customSlidesStore.createSlideSet({
    title: "Set One",
    slides: [{ text: "One" }, { text: "Two" }, { text: "Three" }]
  });

  await mediaStore.createMediaFile({
    filename: "Clip.mp4",
    path: "/media/media/clip.mp4",
    mimeType: "video/mp4",
    duration: 30
  });

  await mediaStore.createMediaFile({
    filename: "Track.mp3",
    path: "/media/media/track.mp3",
    mimeType: "audio/mpeg",
    duration: 120
  });

  const pluginManager = new PluginManager({
    db: connection.db,
    themeEngine: createThemeEngine(themeStore)
  });

  const resolverPlugin: Plugin = {
    name: "test-live-resolver-plugin",
    version: "1.0.0",
    initialize(context) {
      context.registerSlideType(
        {
          id: "songs",
          label: "Songs"
        },
        async () => "<div>song renderer</div>"
      );

      context.registerSlideResolver("songs", () => {
        return [
          { id: "songs:1:0", title: "Song 1", text: "Song verse 1" },
          { id: "songs:1:1", title: "Song 1", text: "Song verse 2" }
        ];
      });

      context.registerSlideType(
        {
          id: "images",
          label: "Images"
        },
        async () => "<div>images renderer</div>"
      );

      context.registerSlideResolver("images", (request) => {
        if (request.contentId.startsWith("group:")) {
          return [
            {
              id: "images:group:0",
              title: "Group Image 1",
              text: "Group Image 1",
              content: {
                imageUrl: "/media/images/group-1.jpg",
                path: "/media/images/group-1.jpg"
              }
            },
            {
              id: "images:group:1",
              title: "Group Image 2",
              text: "Group Image 2",
              content: {
                imageUrl: "/media/images/group-2.jpg",
                path: "/media/images/group-2.jpg"
              }
            }
          ];
        }

        return [
          {
            id: "images:single:0",
            title: "Single Image",
            text: "Single Image",
            content: {
              imageUrl: "/media/images/single.jpg",
              path: "/media/images/single.jpg"
            }
          }
        ];
      });

      context.registerSlideType(
        {
          id: "media",
          label: "Media"
        },
        async () => "<div>media renderer</div>"
      );

      context.registerSlideResolver("media", () => {
        return [{ id: "media:0", title: "Media", text: "Media Slide" }];
      });
    },
    destroy() {
      // no-op
    }
  };

  await pluginManager.registerPlugin(resolverPlugin);

  const viewTemplateRegistry = createViewTemplateRegistry(pluginManager);

  const syncEngine = new WebSocketSyncEngine();
  syncEngine.setTemplateRegistry(viewTemplateRegistry);
  const displaySocket = new TestSocket();
  syncEngine.handleOpen(displaySocket, { connectionType: "display" });
  displaySocket.messages.length = 0;

  const { app } = createApp({
    themeStore,
    serviceStore,
    customSlidesStore,
    mediaStore,
    pluginManager,
    syncEngine
  });

  artifacts.push({
    dir,
    close: () => closeDatabaseConnection(connection)
  });

  return { app, displaySocket };
};

const createServiceWithItems = async (
  app: Pick<Hono, "request">,
  options: {
    name?: string;
    firstPluginType?: string;
    secondPluginType?: string;
    firstContentId?: string;
    secondContentId?: string;
  } = {}
): Promise<{ serviceId: string; itemIds: [string, string] }> => {
  const createServiceResponse = await app.request("/api/services", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: options.name ?? "Sunday Service"
    })
  });

  const service = (await createServiceResponse.json()) as { id: string };

  const first = await app.request(`/api/services/${service.id}/items`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      pluginType: options.firstPluginType ?? "custom-slides",
      contentId: options.firstContentId ?? "1"
    })
  });

  const second = await app.request(`/api/services/${service.id}/items`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      pluginType: options.secondPluginType ?? "songs",
      contentId: options.secondContentId ?? "songs:1"
    })
  });

  const firstBody = (await first.json()) as { id: string };
  const secondBody = (await second.json()) as { id: string };

  return {
    serviceId: service.id,
    itemIds: [firstBody.id, secondBody.id]
  };
};

beforeEach(() => {
  artifacts.length = 0;
});

afterEach(() => {
  for (const artifact of artifacts.splice(0, artifacts.length)) {
    artifact.close();
    rmSync(artifact.dir, { recursive: true, force: true });
  }
});

describe("live routes", () => {
  test("GET /api/live/state returns idle state before go-live", async () => {
    const { app } = await createLiveApiApp();

    const response = await app.request("/api/live/state");
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      state: "idle" | "live";
      isLive: boolean;
      isBlanked: boolean;
      currentServiceId: string | null;
      currentItemIndex: number;
      currentSlideIndex: number;
    };

    expect(body.state).toBe("idle");
    expect(body.isLive).toBe(false);
    expect(body.isBlanked).toBe(false);
    expect((body as { transitionType?: string }).transitionType).toBe("fade");
    expect((body as { transitionDurationMs?: number }).transitionDurationMs).toBe(300);
    expect(body.currentServiceId).toBeNull();
  });

  test("POST /api/live/go goes live with selected item", async () => {
    const { app } = await createLiveApiApp();
    const seeded = await createServiceWithItems(app);

    const response = await app.request("/api/live/go", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        serviceId: seeded.serviceId,
        itemId: seeded.itemIds[0]
      })
    });

    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      state: "idle" | "live";
      isLive: boolean;
      currentServiceId: string;
      currentItemId: string;
      currentItemIndex: number;
      currentSlideIndex: number;
      slide: { text: string };
    };

    expect(body.state).toBe("live");
    expect(body.isLive).toBe(true);
    expect(body.currentServiceId).toBe(seeded.serviceId);
    expect(body.currentItemId).toBe(seeded.itemIds[0]);
    expect(body.currentItemIndex).toBe(0);
    expect(body.currentSlideIndex).toBe(0);
    expect(body.slide.text).toContain("One");
  });

  test("POST /api/live/next advances within slide set", async () => {
    const { app } = await createLiveApiApp();
    const seeded = await createServiceWithItems(app);

    await app.request("/api/live/go", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serviceId: seeded.serviceId, itemId: seeded.itemIds[0] })
    });

    const nextResponse = await app.request("/api/live/next", { method: "POST" });
    expect(nextResponse.status).toBe(200);

    const body = (await nextResponse.json()) as { currentItemIndex: number; currentSlideIndex: number };

    expect(body.currentItemIndex).toBe(0);
    expect(body.currentSlideIndex).toBe(1);
  });

  test("POST /api/live/next on end-of-item advances to next item", async () => {
    const { app } = await createLiveApiApp();
    const seeded = await createServiceWithItems(app);

    await app.request("/api/live/go", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serviceId: seeded.serviceId, itemId: seeded.itemIds[0] })
    });

    await app.request("/api/live/next", { method: "POST" });
    await app.request("/api/live/next", { method: "POST" });

    const transitionResponse = await app.request("/api/live/next", { method: "POST" });
    expect(transitionResponse.status).toBe(200);

    const body = (await transitionResponse.json()) as { currentItemIndex: number; currentSlideIndex: number; currentItemId: string };

    expect(body.currentItemIndex).toBe(1);
    expect(body.currentSlideIndex).toBe(0);
    expect(body.currentItemId).toBe(seeded.itemIds[1]);
  });

  test("POST /api/live/prev at start is a no-op", async () => {
    const { app } = await createLiveApiApp();
    const seeded = await createServiceWithItems(app);

    await app.request("/api/live/go", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serviceId: seeded.serviceId, itemId: seeded.itemIds[0] })
    });

    const prevResponse = await app.request("/api/live/prev", { method: "POST" });
    expect(prevResponse.status).toBe(200);

    const body = (await prevResponse.json()) as { currentItemIndex: number; currentSlideIndex: number; currentItemId: string };

    expect(body.currentItemIndex).toBe(0);
    expect(body.currentSlideIndex).toBe(0);
    expect(body.currentItemId).toBe(seeded.itemIds[0]);
  });

  test("POST /api/live/next at end is a no-op", async () => {
    const { app } = await createLiveApiApp();
    const seeded = await createServiceWithItems(app, {
      firstPluginType: "media",
      secondPluginType: "media"
    });

    await app.request("/api/live/go", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serviceId: seeded.serviceId, itemId: seeded.itemIds[1] })
    });

    const before = (await (await app.request("/api/live/state")).json()) as {
      currentItemIndex: number;
      currentSlideIndex: number;
    };

    const nextResponse = await app.request("/api/live/next", { method: "POST" });
    expect(nextResponse.status).toBe(200);

    const after = (await nextResponse.json()) as {
      currentItemIndex: number;
      currentSlideIndex: number;
    };

    expect(after.currentItemIndex).toBe(before.currentItemIndex);
    expect(after.currentSlideIndex).toBe(before.currentSlideIndex);
  });

  test("POST /api/live/blank toggles blank mode", async () => {
    const { app } = await createLiveApiApp();
    const seeded = await createServiceWithItems(app);

    await app.request("/api/live/go", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serviceId: seeded.serviceId, itemId: seeded.itemIds[0] })
    });

    const blankOn = await app.request("/api/live/blank", { method: "POST" });
    expect(blankOn.status).toBe(200);

    const blankOnBody = (await blankOn.json()) as { isBlanked: boolean };
    expect(blankOnBody.isBlanked).toBe(true);

    const blankOff = await app.request("/api/live/blank", { method: "POST" });
    const blankOffBody = (await blankOff.json()) as { isBlanked: boolean };
    expect(blankOffBody.isBlanked).toBe(false);
  });

  test("POST /api/live/goto jumps to another service item", async () => {
    const { app } = await createLiveApiApp();
    const seeded = await createServiceWithItems(app);

    await app.request("/api/live/go", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serviceId: seeded.serviceId, itemId: seeded.itemIds[0] })
    });

    const gotoResponse = await app.request("/api/live/goto", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        serviceId: seeded.serviceId,
        itemId: seeded.itemIds[1]
      })
    });

    expect(gotoResponse.status).toBe(200);

    const body = (await gotoResponse.json()) as { currentItemIndex: number; currentSlideIndex: number; currentItemId: string };

    expect(body.currentItemIndex).toBe(1);
    expect(body.currentSlideIndex).toBe(0);
    expect(body.currentItemId).toBe(seeded.itemIds[1]);
  });

  test("POST /api/live/go validates payload and returns 400", async () => {
    const { app } = await createLiveApiApp();

    const response = await app.request("/api/live/go", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serviceId: "" })
    });

    expect(response.status).toBe(400);
  });

  test("POST /api/live/go returns 400 for unknown service", async () => {
    const { app } = await createLiveApiApp();

    const response = await app.request("/api/live/go", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serviceId: "9999", itemIndex: 0 })
    });

    expect(response.status).toBe(400);
  });

  test("PUT /api/settings/transition updates transition config", async () => {
    const { app } = await createLiveApiApp();

    const response = await app.request("/api/settings/transition", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ transitionType: "slide-left" })
    });

    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      transitionType: string;
      transitionDurationMs: number;
    };

    expect(body.transitionType).toBe("slide-left");
    expect(body.transitionDurationMs).toBe(300);

    const stateResponse = await app.request("/api/live/state");
    const state = (await stateResponse.json()) as {
      transitionType?: string;
      transitionDurationMs?: number;
    };

    expect(state.transitionType).toBe("slide-left");
    expect(state.transitionDurationMs).toBe(300);
  });

  test("PUT /api/settings/transition validates payload", async () => {
    const { app } = await createLiveApiApp();

    const response = await app.request("/api/settings/transition", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ transitionType: "spin" })
    });

    expect(response.status).toBe(400);
  });

  test("POST /api/live/media/play, /pause, /stop update playback state for live media", async () => {
    const { app, displaySocket } = await createLiveApiApp();
    const seeded = await createServiceWithItems(app, {
      firstPluginType: "media",
      secondPluginType: "songs",
      firstContentId: "1",
      secondContentId: "songs:1"
    });

    await app.request("/api/live/go", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serviceId: seeded.serviceId, itemId: seeded.itemIds[0] })
    });

    const playResponse = await app.request("/api/live/media/play", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mediaId: "1" })
    });

    expect(playResponse.status).toBe(200);
    const playBody = (await playResponse.json()) as {
      mediaPlaybackState: { mediaId: string | null; playbackState: string; updatedAt: string };
      state: { slide: { html?: string } };
    };

    expect(playBody.mediaPlaybackState.mediaId).toBe("1");
    expect(playBody.mediaPlaybackState.playbackState).toBe("playing");
    expect(playBody.state.slide.html).toContain('data-playback-state="playing"');

    const playBroadcast = findLatestMessage<{ mediaId: string | null; playbackState: string; updatedAt: string }>(
      displaySocket,
      "live:media:play"
    );
    expect(playBroadcast).toEqual(playBody.mediaPlaybackState);

    const pauseResponse = await app.request("/api/live/media/pause", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mediaId: "media:1" })
    });

    expect(pauseResponse.status).toBe(200);
    const pauseBody = (await pauseResponse.json()) as {
      mediaPlaybackState: { mediaId: string | null; playbackState: string; updatedAt: string };
      state: { slide: { html?: string } };
    };

    expect(pauseBody.mediaPlaybackState.mediaId).toBe("1");
    expect(pauseBody.mediaPlaybackState.playbackState).toBe("paused");
    expect(pauseBody.state.slide.html).toContain('data-playback-state="paused"');

    const pauseBroadcast = findLatestMessage<{ mediaId: string | null; playbackState: string; updatedAt: string }>(
      displaySocket,
      "live:media:pause"
    );
    expect(pauseBroadcast).toEqual(pauseBody.mediaPlaybackState);

    const stopResponse = await app.request("/api/live/media/stop", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mediaId: "1" })
    });

    expect(stopResponse.status).toBe(200);
    const stopBody = (await stopResponse.json()) as {
      mediaPlaybackState: { mediaId: string | null; playbackState: string; updatedAt: string };
    };

    expect(stopBody.mediaPlaybackState.mediaId).toBeNull();
    expect(stopBody.mediaPlaybackState.playbackState).toBe("stopped");

    const stopBroadcast = findLatestMessage<{ mediaId: string | null; playbackState: string; updatedAt: string }>(
      displaySocket,
      "live:media:stop"
    );
    expect(stopBroadcast).toEqual(stopBody.mediaPlaybackState);

    const invalidPlay = await app.request("/api/live/media/play", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mediaId: "abc" })
    });

    expect(invalidPlay.status).toBe(400);
  });

});
