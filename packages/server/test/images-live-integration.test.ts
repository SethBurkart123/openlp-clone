import { describe, expect, test } from "bun:test";
import type { Plugin } from "@worship-presenter/core";
import { createInMemoryServiceStore } from "../src/services/store";
import { createInMemoryThemeStore, createThemeEngine } from "../src/themes/store";
import { createInMemoryImagesStore } from "../src/plugins/images-store";
import { WebSocketSyncEngine, type SyncSocket } from "../src/websocket/sync-engine";
import { LiveEngine } from "../src/live/live-engine";
import { PluginManager } from "../src/plugin-manager";

class MockSocket implements SyncSocket {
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

const findLatestMessage = <TPayload = unknown>(socket: MockSocket, type: string): TPayload | null => {
  const match = [...socket.messages]
    .map((message) => JSON.parse(message) as { type: string; payload: unknown })
    .reverse()
    .find((message) => message.type === type);

  return (match?.payload as TPayload | undefined) ?? null;
};

describe("images live integration", () => {
  test("single image renders full-screen html and grouped images navigate across slides", async () => {
    const serviceStore = createInMemoryServiceStore();
    const themeStore = createInMemoryThemeStore();
    const imagesStore = createInMemoryImagesStore();

    await themeStore.ensureDefaultTheme();

    const group = await imagesStore.createGroup({ name: "Backgrounds" });
    const single = await imagesStore.createImage({
      filename: "single.jpg",
      path: "/media/images/single.jpg"
    });

    const grouped1 = await imagesStore.createImage({
      filename: "group-a.jpg",
      path: "/media/images/group-a.jpg",
      groupId: group.id
    });

    const grouped2 = await imagesStore.createImage({
      filename: "group-b.jpg",
      path: "/media/images/group-b.jpg",
      groupId: group.id
    });

    const service = await serviceStore.createService({ name: "Images Service" });
    const firstItem = await serviceStore.addServiceItem(service.id, {
      pluginType: "images",
      contentId: single.id
    });

    const secondItem = await serviceStore.addServiceItem(service.id, {
      pluginType: "images",
      contentId: `group:${group.id}`
    });

    if (!firstItem || !secondItem) {
      throw new Error("Expected service items to be created");
    }

    const syncEngine = new WebSocketSyncEngine();
    const displaySocket = new MockSocket();
    syncEngine.handleOpen(displaySocket, { connectionType: "display" });

    const pluginManager = new PluginManager({
      db: {},
      themeEngine: createThemeEngine(themeStore)
    });

    const resolverPlugin: Plugin = {
      name: "images-resolver",
      version: "1.0.0",
      initialize(context) {
        context.registerSlideResolver("images", async (request) => {
          if (request.contentId.startsWith("group:")) {
            const groupId = request.contentId.slice("group:".length);
            const rows = await imagesStore.listImages();

            return rows
              .filter((row) => row.groupId === groupId)
              .sort((left, right) => Number.parseInt(left.id, 10) - Number.parseInt(right.id, 10))
              .map((row) => ({
                id: row.id,
                title: row.filename,
                text: row.filename,
                content: {
                  imageId: row.id,
                  groupId: row.groupId,
                  filename: row.filename,
                  path: row.path,
                  imageUrl: row.path,
                  caption: row.filename
                }
              }));
          }

          const image = await imagesStore.getImageById(request.contentId);

          if (!image) {
            return [];
          }

          return [
            {
              id: image.id,
              title: image.filename,
              text: image.filename,
              content: {
                imageId: image.id,
                groupId: image.groupId,
                filename: image.filename,
                path: image.path,
                imageUrl: image.path,
                caption: image.filename
              }
            }
          ];
        });
      },
      destroy() {
        // no-op
      }
    };

    await pluginManager.registerPlugin(resolverPlugin);

    const liveEngine = new LiveEngine({
      serviceStore,
      themeStore,
      pluginManager,
      syncEngine
    });

    const state0 = await liveEngine.goLive({ serviceId: service.id, itemId: firstItem.id });
    expect(state0.currentItemIndex).toBe(0);
    expect(state0.currentSlideIndex).toBe(0);
    expect(state0.slide?.html).toContain("image-surface");
    expect(state0.slide?.html).toContain("single.jpg");

    const state1 = await liveEngine.next();
    expect(state1.currentItemIndex).toBe(1);
    expect(state1.currentSlideIndex).toBe(0);
    expect(state1.currentItemId).toBe(secondItem.id);
    expect(state1.slide?.html).toContain(grouped1.path);

    const state2 = await liveEngine.next();
    expect(state2.currentItemIndex).toBe(1);
    expect(state2.currentSlideIndex).toBe(1);
    expect(state2.slide?.html).toContain(grouped2.path);

    const state3 = await liveEngine.prev();
    expect(state3.currentItemIndex).toBe(1);
    expect(state3.currentSlideIndex).toBe(0);
    expect(state3.slide?.html).toContain(grouped1.path);

    const broadcastState = findLatestMessage<{
      state: string;
      currentItemIndex: number;
      currentSlideIndex: number;
      slide: { html?: string };
    }>(displaySocket, "live:state");

    expect(broadcastState?.state).toBe("live");
    expect(broadcastState?.currentItemIndex).toBe(1);
    expect(broadcastState?.currentSlideIndex).toBe(0);
    expect(broadcastState?.slide.html).toContain("image-surface");
  });
});
