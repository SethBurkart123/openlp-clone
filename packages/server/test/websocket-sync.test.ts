import { describe, expect, test } from "bun:test";
import { websocket } from "hono/bun";
import type { ConnectionType, SyncMessage } from "@worship-presenter/core";
import { createApp } from "../src/app";
import {
  WebSocketSyncEngine,
  type SyncSocket,
  type TrackedConnection
} from "../src/websocket/sync-engine";
import { createViewTemplateRegistry } from "../src/view-template-registry";

interface RawSocketMock {
  readonly subscribedTopics: Set<string>;
  subscribe(topic: string): void;
  unsubscribe(topic: string): void;
}

class MockSocket implements SyncSocket {
  public readonly messages: string[] = [];
  public readonly raw: RawSocketMock;

  public constructor() {
    const topics = new Set<string>();

    this.raw = {
      subscribedTopics: topics,
      subscribe: (topic: string) => {
        topics.add(topic);
      },
      unsubscribe: (topic: string) => {
        topics.delete(topic);
      }
    };
  }

  public send(data: string | ArrayBuffer | Uint8Array): void {
    if (typeof data === "string") {
      this.messages.push(data);
      return;
    }

    const buffer = data instanceof Uint8Array ? data : new Uint8Array(data);
    this.messages.push(new TextDecoder().decode(buffer));
  }

  public close(): void {
    // no-op for unit tests
  }
}

const parseMessages = (socket: MockSocket): SyncMessage[] => {
  return socket.messages.map((message) => JSON.parse(message) as SyncMessage);
};

const findMessage = <T extends SyncMessage["type"]>(
  socket: MockSocket,
  type: T
): SyncMessage<T> | undefined => {
  const messages = parseMessages(socket);
  return messages.find((message) => message.type === type) as SyncMessage<T> | undefined;
};

const waitForSocketMessage = <T extends SyncMessage["type"]>(
  ws: WebSocket,
  type: T,
  timeoutMs = 1_500
): Promise<SyncMessage<T>> => {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      ws.removeEventListener("message", onMessage);
      reject(new Error(`Timed out waiting for ${type}`));
    }, timeoutMs);

    const onMessage = (event: MessageEvent<string>) => {
      try {
        const message = JSON.parse(event.data) as SyncMessage;

        if (message.type !== type) {
          return;
        }

        clearTimeout(timeout);
        ws.removeEventListener("message", onMessage);
        resolve(message as SyncMessage<T>);
      } catch {
        // Ignore non-JSON frames
      }
    };

    ws.addEventListener("message", onMessage);
  });
};

const getSingleConnection = (engine: WebSocketSyncEngine): TrackedConnection => {
  const connections = engine.getConnections();
  expect(connections).toHaveLength(1);

  return connections[0]!;
};

describe("WebSocket sync engine", () => {
  test("assigns unique clientId and tracks display connection type", () => {
    const engine = new WebSocketSyncEngine();
    const displaySocket = new MockSocket();

    engine.handleOpen(displaySocket, { connectionType: "display" });

    const connection = getSingleConnection(engine);
    expect(connection.connectionType).toBe("display");
    expect(connection.clientId.length).toBeGreaterThan(0);
    expect(connection.screenId).toBe(connection.clientId);
    expect(displaySocket.raw.subscribedTopics.has("display")).toBe(true);

    const connectMessage = findMessage(displaySocket, "display:connect");
    expect(connectMessage).toBeDefined();
    expect(connectMessage?.payload).toMatchObject({
      connectionType: "display",
      reconnected: false,
      screen: {
        screenId: connection.clientId,
        screenName: "Display 1",
        assignedTemplate: "main-projector",
        connectionStatus: "online"
      }
    });
  });

  test("sends deterministic idle state on initial connect with no live content", () => {
    const engine = new WebSocketSyncEngine();
    const displaySocket = new MockSocket();

    engine.handleOpen(displaySocket, { connectionType: "display" });

    const liveStateMessage = findMessage(displaySocket, "live:state");
    expect(liveStateMessage).toBeDefined();
    expect(liveStateMessage?.payload).toEqual({
      state: "idle",
      slide: null,
      blanked: false,
      transitionType: "fade",
      transitionDurationMs: 300
    });
  });

  test("routes slide updates to all clients in the same room", () => {
    const engine = new WebSocketSyncEngine();
    const sender = new MockSocket();
    const receiver = new MockSocket();

    engine.handleOpen(sender, { connectionType: "display" });
    engine.handleOpen(receiver, { connectionType: "display" });

    sender.messages.length = 0;
    receiver.messages.length = 0;

    engine.handleMessage(
      sender,
      JSON.stringify({
        type: "slide:update",
        payload: {
          slideId: "slide-1",
          text: "Amazing Grace"
        }
      } satisfies SyncMessage<"slide:update">)
    );

    const receiverUpdate = findMessage(receiver, "slide:update");
    expect(receiverUpdate).toBeDefined();
    expect(receiverUpdate?.payload).toEqual({
      slideId: "slide-1",
      text: "Amazing Grace"
    });
  });

  test("supports room-based pub/sub between display and control topics", () => {
    const engine = new WebSocketSyncEngine();
    const displaySocket = new MockSocket();
    const controlSocket = new MockSocket();

    engine.handleOpen(displaySocket, { connectionType: "display" });
    engine.handleOpen(controlSocket, { connectionType: "control" });

    displaySocket.messages.length = 0;
    controlSocket.messages.length = 0;

    engine.handleMessage(
      controlSocket,
      JSON.stringify({
        type: "slide:transition",
        payload: {
          room: "display" satisfies ConnectionType,
          data: { transition: "fade" }
        }
      } satisfies SyncMessage<"slide:transition">)
    );

    const displayTransition = findMessage(displaySocket, "slide:transition");
    const controlTransition = findMessage(controlSocket, "slide:transition");

    expect(displayTransition?.payload).toEqual({ transition: "fade" });
    expect(controlTransition).toBeUndefined();
  });

  test("broadcasts display:connect to control topic subscribers when a display connects", () => {
    const engine = new WebSocketSyncEngine();
    const controlSocket = new MockSocket();

    engine.handleOpen(controlSocket, { connectionType: "control", requestedClientId: "control-1" });
    controlSocket.messages.length = 0;

    const displaySocket = new MockSocket();
    engine.handleOpen(displaySocket, { connectionType: "display", requestedClientId: "display-lobby" });

    const controlConnect = findMessage(controlSocket, "display:connect");
    expect(controlConnect?.payload).toMatchObject({
      clientId: "display-lobby",
      connectionType: "display",
      reconnected: false,
      screen: {
        screenId: "display-lobby",
        connectionStatus: "online"
      }
    });
  });

  test("broadcasts display:disconnect to control topic subscribers when a display disconnects", () => {
    const engine = new WebSocketSyncEngine();
    const controlSocket = new MockSocket();

    engine.handleOpen(controlSocket, { connectionType: "control", requestedClientId: "control-1" });
    controlSocket.messages.length = 0;

    const displaySocket = new MockSocket();
    engine.handleOpen(displaySocket, { connectionType: "display", requestedClientId: "display-balcony" });
    controlSocket.messages.length = 0;

    engine.handleClose(displaySocket);

    const controlDisconnect = findMessage(controlSocket, "display:disconnect");
    expect(controlDisconnect?.payload).toMatchObject({
      clientId: "display-balcony",
      connectionType: "display",
      screen: {
        screenId: "display-balcony",
        connectionStatus: "offline"
      }
    });
  });

  test("hydrates late-joining displays with current live state immediately", () => {
    const engine = new WebSocketSyncEngine();
    const existingDisplay = new MockSocket();

    engine.handleOpen(existingDisplay, { connectionType: "display" });

    existingDisplay.messages.length = 0;

    engine.handleMessage(
      existingDisplay,
      JSON.stringify({
        type: "live:state",
        payload: {
          state: "live",
          slide: {
            id: "slide-3",
            title: "Bridge"
          },
          blanked: false,
          transitionType: "slide-left"
        }
      } satisfies SyncMessage<"live:state">)
    );

    const lateJoiner = new MockSocket();
    engine.handleOpen(lateJoiner, { connectionType: "display" });

    const hydratedState = findMessage(lateJoiner, "live:state");
    expect(hydratedState?.payload).toMatchObject({
      state: "live",
      slide: {
        id: "slide-3",
        title: "Bridge",
        renderHints: {
          templateId: "main-projector",
          assignedTemplate: "main-projector"
        }
      },
      blanked: false,
      transitionType: "slide-left",
      transitionDurationMs: 300
    });
  });

  test("removes disconnected clients from connection tracking", () => {
    const engine = new WebSocketSyncEngine();
    const displaySocket = new MockSocket();

    engine.handleOpen(displaySocket, { connectionType: "display" });
    expect(engine.getConnections()).toHaveLength(1);

    engine.handleClose(displaySocket);

    expect(engine.getConnections()).toHaveLength(0);
    expect(displaySocket.raw.subscribedTopics.has("display")).toBe(false);
  });

  test("detects reconnection when client reconnects with prior clientId", () => {
    const engine = new WebSocketSyncEngine();
    const firstSocket = new MockSocket();

    engine.handleOpen(firstSocket, {
      connectionType: "display",
      requestedClientId: "display-123"
    });

    engine.handleClose(firstSocket);

    const secondSocket = new MockSocket();

    engine.handleOpen(secondSocket, {
      connectionType: "display",
      requestedClientId: "display-123"
    });

    const reconnectMessage = findMessage(secondSocket, "display:connect");

    expect(reconnectMessage?.payload).toMatchObject({
      clientId: "display-123",
      reconnected: true
    });
  });

  test("tracks known screens and preserves template/name across reconnect", () => {
    const engine = new WebSocketSyncEngine();
    const firstSocket = new MockSocket();

    engine.handleOpen(firstSocket, {
      connectionType: "display",
      requestedClientId: "display-screen-1"
    });

    const renamed = engine.updateScreenName("display-screen-1", "Main Auditorium");
    expect(renamed?.screenName).toBe("Main Auditorium");

    const retargeted = engine.updateScreenTemplate("display-screen-1", "stage-monitor");
    expect(retargeted?.assignedTemplate).toBe("stage-monitor");

    engine.handleClose(firstSocket);

    const afterClose = engine.getScreen("display-screen-1");
    expect(afterClose).toMatchObject({
      screenId: "display-screen-1",
      screenName: "Main Auditorium",
      assignedTemplate: "stage-monitor",
      connectionStatus: "offline"
    });

    const secondSocket = new MockSocket();
    engine.handleOpen(secondSocket, {
      connectionType: "display",
      requestedClientId: "display-screen-1"
    });

    const afterReconnect = engine.getScreen("display-screen-1");
    expect(afterReconnect).toMatchObject({
      screenId: "display-screen-1",
      screenName: "Main Auditorium",
      assignedTemplate: "stage-monitor",
      connectionStatus: "online"
    });
  });

  test("hydrates display live state with screen-specific render hints", () => {
    const engine = new WebSocketSyncEngine();
    const first = new MockSocket();
    const second = new MockSocket();

    engine.handleOpen(first, {
      connectionType: "display",
      requestedClientId: "display-main"
    });
    engine.handleOpen(second, {
      connectionType: "display",
      requestedClientId: "display-stage"
    });

    const viewTemplateRegistry = createViewTemplateRegistry({
      getViewTemplates: () => []
    });

    engine.setTemplateRegistry(viewTemplateRegistry);
    engine.updateScreenTemplate("display-main", "main-projector");
    engine.updateScreenTemplate("display-stage", "stage-monitor");

    first.messages.length = 0;
    second.messages.length = 0;

    engine.handleMessage(
      first,
      JSON.stringify({
        type: "live:state",
        payload: {
          state: "live",
          slide: {
            id: "slide-42",
            title: "Verse",
            text: "Amazing Grace"
          },
          blanked: false,
          transitionType: "fade"
        }
      } satisfies SyncMessage<"live:state">)
    );

    const firstLiveState = findMessage(first, "live:state");
    const secondLiveState = findMessage(second, "live:state");

    expect(firstLiveState?.payload).toMatchObject({
      slide: {
        renderHints: {
          screenId: "display-main",
          templateId: "main-projector",
          assignedTemplate: "main-projector"
        }
      }
    });

    expect(secondLiveState?.payload).toMatchObject({
      slide: {
        renderHints: {
          screenId: "display-stage",
          templateId: "stage-monitor",
          assignedTemplate: "stage-monitor"
        }
      }
    });
  });

  test("renders template-specific html per screen for the same live slide", () => {
    const engine = new WebSocketSyncEngine();
    const main = new MockSocket();
    const stage = new MockSocket();

    engine.handleOpen(main, {
      connectionType: "display",
      requestedClientId: "display-main"
    });
    engine.handleOpen(stage, {
      connectionType: "display",
      requestedClientId: "display-stage"
    });

    const registry = createViewTemplateRegistry({
      getViewTemplates: () => []
    });

    engine.setTemplateRegistry(registry);
    engine.updateScreenTemplate("display-main", "main-projector");
    engine.updateScreenTemplate("display-stage", "stage-monitor");

    main.messages.length = 0;
    stage.messages.length = 0;

    engine.handleMessage(
      main,
      JSON.stringify({
        type: "live:state",
        payload: {
          state: "live",
          slide: {
            id: "song:1:1",
            text: "Amazing Grace",
            content: {
              sectionLabel: "Verse 1"
            }
          },
          nextSlide: {
            id: "song:1:2",
            text: "How sweet the sound"
          },
          blanked: false,
          transitionType: "fade"
        }
      } satisfies SyncMessage<"live:state">)
    );

    const mainLiveState = findMessage(main, "live:state");
    const stageLiveState = findMessage(stage, "live:state");

    expect(mainLiveState).toBeDefined();
    expect(stageLiveState).toBeDefined();

    const mainSlide = (mainLiveState?.payload as { slide?: { html?: string } }).slide;
    const stageSlide = (stageLiveState?.payload as { slide?: { html?: string } }).slide;

    expect(mainSlide?.html).toContain("slide-surface");
    expect(stageSlide?.html).toContain("stage-monitor-template");
    expect(stageSlide?.html).toContain("Verse 1");
    expect(stageSlide?.html).toContain("How sweet the sound");
    expect(mainSlide?.html).not.toContain("stage-monitor-template");
  });

  test("screen template switching mid-service updates hydrated html", () => {
    const engine = new WebSocketSyncEngine();
    const display = new MockSocket();

    engine.handleOpen(display, {
      connectionType: "display",
      requestedClientId: "display-switch"
    });

    const registry = createViewTemplateRegistry({
      getViewTemplates: () => []
    });

    engine.setTemplateRegistry(registry);

    display.messages.length = 0;

    engine.handleMessage(
      display,
      JSON.stringify({
        type: "live:state",
        payload: {
          state: "live",
          slide: {
            id: "song:1:3",
            text: "Through many dangers"
          },
          nextSlide: {
            id: "song:1:4",
            text: "Toils and snares"
          },
          blanked: false,
          transitionType: "fade"
        }
      } satisfies SyncMessage<"live:state">)
    );

    const projectorMessage = findMessage(display, "live:state");

    expect((projectorMessage?.payload as { slide?: { html?: string } }).slide?.html).toContain("slide-surface");

    display.messages.length = 0;

    const updated = engine.updateScreenTemplate("display-switch", "lyrics-only");
    expect(updated?.assignedTemplate).toBe("lyrics-only");

    const switchedMessage = findMessage(display, "live:state");
    const switchedHtml = (switchedMessage?.payload as { slide?: { html?: string } }).slide?.html ?? "";

    expect(switchedHtml).toContain("lyrics-only-template");
    expect(switchedHtml).toContain("Through many dangers");
    expect(switchedHtml).not.toContain("stage-monitor-template");
  });

  test("assigns sequential friendly names to new display connections", () => {
    const engine = new WebSocketSyncEngine();
    const socket1 = new MockSocket();
    const socket2 = new MockSocket();
    const socket3 = new MockSocket();

    engine.handleOpen(socket1, { connectionType: "display", requestedClientId: "display-aaa" });
    engine.handleOpen(socket2, { connectionType: "display", requestedClientId: "display-bbb" });
    engine.handleOpen(socket3, { connectionType: "display", requestedClientId: "display-ccc" });

    const screens = engine.getScreens();

    const screenNames = screens.map((s) => s.screenName).sort();
    expect(screenNames).toEqual(["Display 1", "Display 2", "Display 3"]);
  });

  test("reconnecting display retains its friendly name, does not increment counter", () => {
    const engine = new WebSocketSyncEngine();
    const first = new MockSocket();

    engine.handleOpen(first, { connectionType: "display", requestedClientId: "display-persist" });

    const screen1 = engine.getScreen("display-persist");
    expect(screen1?.screenName).toBe("Display 1");

    engine.handleClose(first);

    const second = new MockSocket();
    engine.handleOpen(second, { connectionType: "display", requestedClientId: "display-persist" });

    const screen2 = engine.getScreen("display-persist");
    expect(screen2?.screenName).toBe("Display 1");
    expect(screen2?.connectionStatus).toBe("online");

    // A new display should get Display 2, not Display 1
    const third = new MockSocket();
    engine.handleOpen(third, { connectionType: "display", requestedClientId: "display-new" });

    const screen3 = engine.getScreen("display-new");
    expect(screen3?.screenName).toBe("Display 2");
  });

  test("renamed display preserves custom name across reconnect, new displays still get next sequential number", () => {
    const engine = new WebSocketSyncEngine();
    const socket1 = new MockSocket();

    engine.handleOpen(socket1, { connectionType: "display", requestedClientId: "display-rename-test" });
    expect(engine.getScreen("display-rename-test")?.screenName).toBe("Display 1");

    engine.updateScreenName("display-rename-test", "Main Projector");
    expect(engine.getScreen("display-rename-test")?.screenName).toBe("Main Projector");

    engine.handleClose(socket1);

    const socket2 = new MockSocket();
    engine.handleOpen(socket2, { connectionType: "display", requestedClientId: "display-rename-test" });
    expect(engine.getScreen("display-rename-test")?.screenName).toBe("Main Projector");

    const socket3 = new MockSocket();
    engine.handleOpen(socket3, { connectionType: "display", requestedClientId: "display-another" });
    expect(engine.getScreen("display-another")?.screenName).toBe("Display 2");
  });

  test("display:connect payload includes friendly name in screen object", () => {
    const engine = new WebSocketSyncEngine();
    const controlSocket = new MockSocket();

    engine.handleOpen(controlSocket, { connectionType: "control", requestedClientId: "control-1" });
    controlSocket.messages.length = 0;

    const displaySocket = new MockSocket();
    engine.handleOpen(displaySocket, { connectionType: "display", requestedClientId: "display-friendly" });

    const connectMessage = findMessage(displaySocket, "display:connect");
    expect(connectMessage?.payload).toMatchObject({
      screen: {
        screenName: "Display 1"
      }
    });

    const controlConnect = findMessage(controlSocket, "display:connect");
    expect(controlConnect?.payload).toMatchObject({
      screen: {
        screenName: "Display 1"
      }
    });
  });

  test("/ws route accepts WebSocket connections", async () => {
    const { app } = createApp();

    const server = Bun.serve({
      port: 0,
      fetch: app.fetch,
      websocket
    });

    const client = new WebSocket(`ws://localhost:${server.port}/ws?type=display&clientId=display-route-test`);

    try {
      const connectMessage = await waitForSocketMessage(client, "display:connect");
      expect(connectMessage.payload).toMatchObject({
        connectionType: "display",
        clientId: "display-route-test",
        reconnected: false
      });
    } finally {
      client.close();
      server.stop(true);
    }
  });

  test("/ws route maps query params to connection metadata for control clients", async () => {
    const { app } = createApp();

    const server = Bun.serve({
      port: 0,
      fetch: app.fetch,
      websocket
    });

    const first = new WebSocket(`ws://localhost:${server.port}/ws?type=control&clientId=control-qp-1`);

    try {
      const firstConnect = await waitForSocketMessage(first, "display:connect");
      expect(firstConnect.payload).toMatchObject({
        connectionType: "control",
        clientId: "control-qp-1",
        reconnected: false
      });
    } finally {
      first.close();
    }

    const second = new WebSocket(`ws://localhost:${server.port}/ws?type=control&clientId=control-qp-1`);

    try {
      const reconnectMessage = await waitForSocketMessage(second, "display:connect");
      expect(reconnectMessage.payload).toMatchObject({
        connectionType: "control",
        clientId: "control-qp-1",
        reconnected: true
      });
    } finally {
      second.close();
      server.stop(true);
    }
  });
});
