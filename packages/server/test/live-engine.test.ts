import { describe, expect, test } from "bun:test";
import {
  TransitionType,
  type LiveStatePayload,
  type Plugin,
  type SyncMessage
} from "@worship-presenter/core";
import { createInMemoryServiceStore } from "../src/services/store";
import { WebSocketSyncEngine, type SyncSocket } from "../src/websocket/sync-engine";
import { createInMemoryThemeStore, createThemeEngine } from "../src/themes/store";
import { createInMemoryCustomSlidesStore } from "../src/plugins/custom-slides-store";
import { createInMemoryMediaStore } from "../src/plugins/media-store";
import { LiveEngine, type LiveSlide } from "../src/live/live-engine";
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

    const buffer = data instanceof Uint8Array ? data : new Uint8Array(data);
    this.messages.push(new TextDecoder().decode(buffer));
  }

  public close(): void {
    // no-op for tests
  }
}

const parseMessages = (socket: MockSocket): SyncMessage[] => {
  return socket.messages.map((message) => JSON.parse(message) as SyncMessage);
};

const findLatestMessage = <TType extends SyncMessage["type"]>(socket: MockSocket, type: TType): SyncMessage<TType> | null => {
  const match = [...parseMessages(socket)].reverse().find((message) => message.type === type);
  return (match as SyncMessage<TType>) ?? null;
};

const clearSocketMessages = (...sockets: MockSocket[]): void => {
  for (const socket of sockets) {
    socket.messages.length = 0;
  }
};

const createFixture = async (options?: { songsResolverSlideCount?: number }) => {
  const serviceStore = createInMemoryServiceStore();
  const themeStore = createInMemoryThemeStore();
  const customSlidesStore = createInMemoryCustomSlidesStore();
  const mediaStore = createInMemoryMediaStore();
  await themeStore.ensureDefaultTheme();

  await customSlidesStore.createSlideSet({
    title: "Custom Set 1",
    slides: [{ text: "Custom One" }, { text: "Custom Two" }, { text: "Custom Three" }]
  });

  await mediaStore.createMediaFile({
    filename: "Clip.mp4",
    path: "/media/media/clip.mp4",
    mimeType: "video/mp4",
    duration: 30
  });

  const service = await serviceStore.createService({ name: "Sunday Service" });

  const firstItem = await serviceStore.addServiceItem(service.id, {
    pluginType: "custom-slides",
    contentId: "1"
  });

  const secondItem = await serviceStore.addServiceItem(service.id, {
    pluginType: "songs",
    contentId: "songs:1"
  });

  if (!firstItem || !secondItem) {
    throw new Error("Failed to seed service items");
  }

  const syncEngine = new WebSocketSyncEngine();
  const displaySocket = new MockSocket();
  const controlSocket = new MockSocket();

  syncEngine.handleOpen(displaySocket, { connectionType: "display" });
  syncEngine.handleOpen(controlSocket, { connectionType: "control" });

  clearSocketMessages(displaySocket, controlSocket);

  const pluginManager = new PluginManager({
    db: {},
    themeEngine: createThemeEngine(themeStore)
  });

  const songsResolverSlideCount = options?.songsResolverSlideCount ?? 2;

  const resolverPlugin: Plugin = {
    name: "test-resolver-plugin",
    version: "1.0.0",
    initialize(context) {
      context.registerSlideResolver("songs", () => {
        return Array.from({ length: songsResolverSlideCount }, (_, index) => ({
          id: `songs:1:${index}`,
          title: "Songs Item",
          text: `Verse ${index + 1}`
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
    mediaStore,
    syncEngine
  });

  return {
    service,
    firstItem,
    secondItem,
    syncEngine,
    liveEngine,
    displaySocket,
    controlSocket
  };
};

describe("LiveEngine state machine", () => {
  test("goLive initializes state and broadcasts to display + control", async () => {
    const fixture = await createFixture();

    const state = await fixture.liveEngine.goLive({
      serviceId: fixture.service.id,
      itemId: fixture.firstItem.id
    });

    expect(state.isLive).toBe(true);
    expect(state.isBlanked).toBe(false);
    expect(state.transitionType).toBe(TransitionType.Fade);
    expect(state.transitionDurationMs).toBe(300);
    expect(state.currentServiceId).toBe(fixture.service.id);
    expect(state.currentItemIndex).toBe(0);
    expect(state.currentSlideIndex).toBe(0);
    expect(state.currentItemId).toBe(fixture.firstItem.id);
    expect(state.slide).not.toBeNull();
    expect(state.slide?.text).toBe("Custom One");

    const displayPayload = findLatestMessage(fixture.displaySocket, "live:state")?.payload as LiveStatePayload;
    expect(displayPayload).toMatchObject({
      state: "live",
      transitionType: TransitionType.Fade,
      transitionDurationMs: 300,
      currentServiceId: fixture.service.id,
      currentItemIndex: 0,
      currentSlideIndex: 0,
      currentItemId: fixture.firstItem.id
    });

    const controlPayload = findLatestMessage(fixture.controlSocket, "live:state")?.payload as LiveStatePayload;
    expect(controlPayload).toMatchObject({
      state: "live",
      transitionType: TransitionType.Fade,
      transitionDurationMs: 300,
      currentServiceId: fixture.service.id,
      currentItemIndex: 0,
      currentSlideIndex: 0,
      currentItemId: fixture.firstItem.id
    });
  });

  test("goLive accepts itemIndex target", async () => {
    const fixture = await createFixture();

    const state = await fixture.liveEngine.goLive({
      serviceId: fixture.service.id,
      itemIndex: 1
    });

    expect(state.currentItemIndex).toBe(1);
    expect(state.currentSlideIndex).toBe(0);
    expect(state.currentItemId).toBe(fixture.secondItem.id);
  });

  test("next advances within current item slides", async () => {
    const fixture = await createFixture();

    await fixture.liveEngine.goLive({ serviceId: fixture.service.id, itemId: fixture.firstItem.id });
    const state = await fixture.liveEngine.next();

    expect(state.currentItemIndex).toBe(0);
    expect(state.currentSlideIndex).toBe(1);
    expect(state.slide?.text).toBe("Custom Two");
  });

  test("next on final slide of item advances to first slide of next item", async () => {
    const fixture = await createFixture();

    await fixture.liveEngine.goLive({ serviceId: fixture.service.id, itemId: fixture.firstItem.id });
    await fixture.liveEngine.next();
    await fixture.liveEngine.next();

    const state = await fixture.liveEngine.next();

    expect(state.currentItemIndex).toBe(1);
    expect(state.currentSlideIndex).toBe(0);
    expect(state.currentItemId).toBe(fixture.secondItem.id);
  });

  test("next on last slide of last item is a no-op", async () => {
    const fixture = await createFixture();

    await fixture.liveEngine.goLive({ serviceId: fixture.service.id, itemId: fixture.secondItem.id });
    await fixture.liveEngine.next();

    const before = fixture.liveEngine.getState();
    const state = await fixture.liveEngine.next();

    expect(state.currentItemIndex).toBe(before.currentItemIndex);
    expect(state.currentSlideIndex).toBe(before.currentSlideIndex);
  });

  test("prev moves backward within current item", async () => {
    const fixture = await createFixture();

    await fixture.liveEngine.goLive({ serviceId: fixture.service.id, itemId: fixture.secondItem.id });
    await fixture.liveEngine.next();

    const state = await fixture.liveEngine.prev();

    expect(state.currentItemIndex).toBe(1);
    expect(state.currentSlideIndex).toBe(0);
  });

  test("prev on first slide of first item is a no-op", async () => {
    const fixture = await createFixture();

    await fixture.liveEngine.goLive({ serviceId: fixture.service.id, itemId: fixture.firstItem.id });

    const before = fixture.liveEngine.getState();
    const state = await fixture.liveEngine.prev();

    expect(state.currentItemIndex).toBe(before.currentItemIndex);
    expect(state.currentSlideIndex).toBe(before.currentSlideIndex);
  });

  test("prev on first slide of non-first item goes to previous item's last slide", async () => {
    const fixture = await createFixture();

    await fixture.liveEngine.goLive({ serviceId: fixture.service.id, itemId: fixture.secondItem.id });

    const state = await fixture.liveEngine.prev();

    expect(state.currentItemIndex).toBe(0);
    expect(state.currentItemId).toBe(fixture.firstItem.id);
    expect(state.currentSlideIndex).toBe(2);
  });

  test("uses plugin slide resolver output for non-custom plugin items", async () => {
    const fixture = await createFixture({ songsResolverSlideCount: 4 });

    await fixture.liveEngine.goLive({ serviceId: fixture.service.id, itemId: fixture.secondItem.id });

    const state1 = await fixture.liveEngine.next();
    expect(state1.currentItemIndex).toBe(1);
    expect(state1.currentSlideIndex).toBe(1);
    expect(state1.slide?.text).toBe("Verse 2");

    const state2 = await fixture.liveEngine.next();
    expect(state2.currentSlideIndex).toBe(2);
    expect(state2.slide?.text).toBe("Verse 3");

    const state3 = await fixture.liveEngine.next();
    expect(state3.currentSlideIndex).toBe(3);
    expect(state3.slide?.text).toBe("Verse 4");
  });

  test("blank toggles black state and unblank restores output", async () => {
    const fixture = await createFixture();

    await fixture.liveEngine.goLive({ serviceId: fixture.service.id, itemId: fixture.firstItem.id });

    const blanked = await fixture.liveEngine.blank();
    expect(blanked.isBlanked).toBe(true);

    const unblanked = await fixture.liveEngine.blank();
    expect(unblanked.isBlanked).toBe(false);
    expect(unblanked.state).toBe("live");
  });

  test("setTransition updates transition settings and persists while idle/live", async () => {
    const fixture = await createFixture();

    const idleState = fixture.liveEngine.setTransition({ transitionType: TransitionType.SlideRight });
    expect(idleState.transitionType).toBe(TransitionType.SlideRight);
    expect(idleState.transitionDurationMs).toBe(300);

    await fixture.liveEngine.goLive({ serviceId: fixture.service.id, itemId: fixture.firstItem.id });

    const updated = fixture.liveEngine.setTransition({ transitionType: TransitionType.Cut });
    expect(updated.transitionType).toBe(TransitionType.Cut);
    expect(updated.transitionDurationMs).toBe(300);
    expect(updated.state).toBe("live");

    const next = await fixture.liveEngine.next();
    expect(next.transitionType).toBe(TransitionType.Cut);
  });

  test("goto jumps directly to a specific service item", async () => {
    const fixture = await createFixture();

    await fixture.liveEngine.goLive({ serviceId: fixture.service.id, itemId: fixture.firstItem.id });

    const state = await fixture.liveEngine.goto({
      serviceId: fixture.service.id,
      itemId: fixture.secondItem.id
    });

    expect(state.currentItemIndex).toBe(1);
    expect(state.currentSlideIndex).toBe(0);
    expect(state.currentItemId).toBe(fixture.secondItem.id);
  });

  test("broadcasts preload payload for display clients when slide changes", async () => {
    const fixture = await createFixture();

    await fixture.liveEngine.goLive({ serviceId: fixture.service.id, itemId: fixture.firstItem.id });

    const preload = findLatestMessage(fixture.displaySocket, "slide:preload");

    expect(preload).not.toBeNull();
    expect(preload?.payload).toMatchObject({
      serviceId: fixture.service.id,
      from: {
        itemIndex: 0,
        slideIndex: 0
      }
    });

    const preloadPayload = preload?.payload as { nextSlide?: LiveSlide };
    expect(preloadPayload.nextSlide).toBeTruthy();
  });

  test("late-joining display receives current live state immediately", async () => {
    const fixture = await createFixture();

    await fixture.liveEngine.goLive({ serviceId: fixture.service.id, itemId: fixture.firstItem.id });
    await fixture.liveEngine.next();

    const lateJoiner = new MockSocket();
    fixture.syncEngine.handleOpen(lateJoiner, { connectionType: "display" });

    const hydrated = findLatestMessage(lateJoiner, "live:state");
    const hydratedPayload = hydrated?.payload as LiveStatePayload;

    expect(hydratedPayload).toMatchObject({
      state: "live",
      currentServiceId: fixture.service.id,
      currentItemIndex: 0,
      currentSlideIndex: 1
    });
  });
});
