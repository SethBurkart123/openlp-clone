import { describe, expect, test } from "bun:test";
import { createInMemoryServiceStore } from "../src/services/store";
import { createInMemoryThemeStore, createThemeEngine } from "../src/themes/store";
import { createInMemoryCustomSlidesStore } from "../src/plugins/custom-slides-store";
import { WebSocketSyncEngine, type SyncSocket } from "../src/websocket/sync-engine";
import { LiveEngine } from "../src/live/live-engine";
import { PluginManager } from "../src/plugin-manager";
import type { Plugin } from "@worship-presenter/core";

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

describe("custom slides live integration", () => {
  test("go live + next/prev navigates custom slide set and renders html", async () => {
    const serviceStore = createInMemoryServiceStore();
    const themeStore = createInMemoryThemeStore();
    const customSlidesStore = createInMemoryCustomSlidesStore();

    await themeStore.ensureDefaultTheme();

    const createdSet = await customSlidesStore.createSlideSet({
      title: "Welcome Pack",
      slides: [{ text: "Slide One" }, { text: "Slide Two" }, { text: "Slide Three" }]
    });

    const service = await serviceStore.createService({ name: "Sunday" });
    const serviceItem = await serviceStore.addServiceItem(service.id, {
      pluginType: "custom-slides",
      contentId: createdSet.id
    });

    if (!serviceItem) {
      throw new Error("Expected service item to be created");
    }

    const syncEngine = new WebSocketSyncEngine();
    const displaySocket = new MockSocket();
    syncEngine.handleOpen(displaySocket, { connectionType: "display" });

    const pluginManager = new PluginManager({
      db: {},
      themeEngine: createThemeEngine(themeStore)
    });

    const resolverPlugin: Plugin = {
      name: "custom-slides-resolver",
      version: "1.0.0",
      initialize(context) {
        context.registerSlideResolver("custom-slides", async () => {
          const set = await customSlidesStore.getSlideSetById(createdSet.id);

          if (!set) {
            return [];
          }

          return set.slides.map((slide, index) => ({
            id: `${set.id}:${index}`,
            title: set.title,
            text: slide.text,
            content: {
              title: set.title,
              text: slide.text
            }
          }));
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
      customSlidesStore,
      syncEngine
    });

    const state0 = await liveEngine.goLive({ serviceId: service.id, itemId: serviceItem.id });

    expect(state0.currentSlideIndex).toBe(0);
    expect(state0.slide?.text).toBe("Slide One");
    expect(state0.slide?.html).toContain("Slide One");

    const state1 = await liveEngine.next();
    expect(state1.currentSlideIndex).toBe(1);
    expect(state1.slide?.text).toBe("Slide Two");

    const state2 = await liveEngine.next();
    expect(state2.currentSlideIndex).toBe(2);
    expect(state2.slide?.text).toBe("Slide Three");

    const state3 = await liveEngine.prev();
    expect(state3.currentSlideIndex).toBe(1);
    expect(state3.slide?.text).toBe("Slide Two");

    const broadcastState = findLatestMessage<{
      state: string;
      currentSlideIndex: number;
      slide: { text: string; html?: string };
    }>(displaySocket, "live:state");

    expect(broadcastState?.state).toBe("live");
    expect(broadcastState?.currentSlideIndex).toBe(1);
    expect(broadcastState?.slide.text).toBe("Slide Two");
    expect(broadcastState?.slide.html).toContain("slide-surface");
  });
});
