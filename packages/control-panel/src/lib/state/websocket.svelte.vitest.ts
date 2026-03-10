import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { SyncMessage } from "@worship-presenter/core";
import { createControlWebsocketState } from "./websocket.svelte";

const controlClientStorageKey = "worship-presenter.control-client-id";

class MockWebSocket {
  public static instances: MockWebSocket[] = [];

  public readonly url: string;
  public readyState = 0;
  public closeCalls = 0;

  private readonly listeners = new Map<string, Array<(event: Event | MessageEvent<string>) => void>>();

  public constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  public addEventListener(type: string, handler: (event: Event | MessageEvent<string>) => void): void {
    const handlers = this.listeners.get(type) ?? [];
    handlers.push(handler);
    this.listeners.set(type, handlers);
  }

  public removeEventListener(type: string, handler: (event: Event | MessageEvent<string>) => void): void {
    const handlers = this.listeners.get(type) ?? [];
    this.listeners.set(
      type,
      handlers.filter((candidate) => candidate !== handler)
    );
  }

  public close(): void {
    this.closeCalls += 1;
    this.readyState = 3;
    this.emitClose();
  }

  public emitOpen(): void {
    this.readyState = 1;
    this.dispatch("open", new Event("open"));
  }

  public emitClose(): void {
    this.readyState = 3;
    this.dispatch("close", new Event("close"));
  }

  public emitError(): void {
    this.dispatch("error", new Event("error"));
  }

  public emitMessage(payload: SyncMessage | string): void {
    this.dispatch("message", {
      data: typeof payload === "string" ? payload : JSON.stringify(payload)
    } as MessageEvent<string>);
  }

  public listenerCount(type: string): number {
    return this.listeners.get(type)?.length ?? 0;
  }

  private dispatch(type: string, event: Event | MessageEvent<string>): void {
    for (const handler of this.listeners.get(type) ?? []) {
      handler(event);
    }
  }
}

const createStorage = (initial: Record<string, string> = {}) => {
  const values = new Map(Object.entries(initial));

  return {
    getItem(key: string): string | null {
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      values.set(key, value);
    }
  };
};

describe("createControlWebsocketState", () => {
  beforeEach(() => {
    MockWebSocket.instances = [];
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("uses the persisted control client id and applies live-state frames", () => {
    const storage = createStorage({
      [controlClientStorageKey]: "control-existing"
    });
    const state = createControlWebsocketState({
      storage,
      location: {
        protocol: "http:",
        host: "control.local:4101"
      },
      createWebSocket: (url) => new MockWebSocket(url) as unknown as WebSocket
    });

    state.start();

    expect(MockWebSocket.instances).toHaveLength(1);
    expect(MockWebSocket.instances[0]?.url).toContain("/ws");
    expect(MockWebSocket.instances[0]?.url).toContain("type=control");
    expect(MockWebSocket.instances[0]?.url).toContain("clientId=control-existing");

    MockWebSocket.instances[0]?.emitOpen();
    expect(state.connectionStatus).toBe("connected");

    MockWebSocket.instances[0]?.emitMessage({
      type: "live:state",
      payload: {
        state: "live",
        blanked: false,
        isLive: true,
        currentServiceId: "service-1",
        currentItemId: "item-1",
        currentItemIndex: 0,
        currentSlideIndex: 0,
        slide: {
          id: "slide-1",
          text: "WebSocket pushed slide"
        }
      }
    } satisfies SyncMessage<"live:state">);

    expect(state.liveState.slide?.text).toBe("WebSocket pushed slide");
    expect(state.liveState.currentItemId).toBe("item-1");
  });

  test("reconnects after close and reuses the generated client id", () => {
    const storage = createStorage();
    const state = createControlWebsocketState({
      storage,
      location: {
        protocol: "http:",
        host: "localhost:4101"
      },
      reconnectDelayMs: 1500,
      createWebSocket: (url) => new MockWebSocket(url) as unknown as WebSocket
    });

    state.start();

    const firstSocket = MockWebSocket.instances[0];
    const storedClientId = storage.getItem(controlClientStorageKey);

    expect(firstSocket).toBeDefined();
    expect(storedClientId).toMatch(/^control-/);
    expect(firstSocket?.url).toContain(`clientId=${storedClientId}`);

    firstSocket?.emitOpen();
    firstSocket?.emitClose();

    expect(state.connectionStatus).toBe("reconnecting");

    vi.advanceTimersByTime(1499);
    expect(MockWebSocket.instances).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(MockWebSocket.instances).toHaveLength(2);
    expect(MockWebSocket.instances[1]?.url).toContain(`clientId=${storedClientId}`);
  });

  test("refreshes screens when display lifecycle events arrive", () => {
    const onScreensChanged = vi.fn();
    const state = createControlWebsocketState({
      onScreensChanged,
      storage: createStorage(),
      location: {
        protocol: "http:",
        host: "localhost:4101"
      },
      createWebSocket: (url) => new MockWebSocket(url) as unknown as WebSocket
    });

    state.start();

    const socket = MockWebSocket.instances[0];
    socket?.emitMessage({
      type: "display:connect",
      payload: {
        clientId: "display-1",
        connectionType: "display",
        reconnected: false
      }
    } satisfies SyncMessage<"display:connect">);
    socket?.emitMessage({
      type: "display:disconnect",
      payload: {
        clientId: "display-1",
        connectionType: "display"
      }
    } satisfies SyncMessage<"display:disconnect">);
    socket?.emitMessage("not-json");

    expect(onScreensChanged).toHaveBeenCalledTimes(2);
  });

  test("stop closes the socket, removes listeners, and prevents reconnect timers from firing", () => {
    const state = createControlWebsocketState({
      storage: createStorage(),
      location: {
        protocol: "http:",
        host: "localhost:4101"
      },
      reconnectDelayMs: 1500,
      createWebSocket: (url) => new MockWebSocket(url) as unknown as WebSocket
    });

    state.start();

    const socket = MockWebSocket.instances[0];
    expect(socket?.listenerCount("message")).toBe(1);

    state.stop();

    expect(state.connectionStatus).toBe("disconnected");
    expect(socket?.closeCalls).toBe(1);
    expect(socket?.listenerCount("open")).toBe(0);
    expect(socket?.listenerCount("message")).toBe(0);
    expect(socket?.listenerCount("close")).toBe(0);
    expect(socket?.listenerCount("error")).toBe(0);

    vi.advanceTimersByTime(1500);
    expect(MockWebSocket.instances).toHaveLength(1);
  });
});
