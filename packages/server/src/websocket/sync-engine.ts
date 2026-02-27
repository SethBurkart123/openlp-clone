import { DEFAULT_TRANSITION_TYPE, TRANSITION_DURATION_MS } from "@worship-presenter/core";
import type {
  ConnectionType,
  DisplayConnectPayload,
  DisplayDisconnectPayload,
  LiveStatePayload,
  SyncMessage,
  SyncTypedMessage
} from "@worship-presenter/core";

const DISPLAY_TOPIC = "display";
const CONTROL_TOPIC = "control";

export type SyncTopic = "display" | "control";

const INITIAL_LIVE_STATE: LiveStatePayload = {
  state: "idle",
  slide: null,
  blanked: false,
  transitionType: DEFAULT_TRANSITION_TYPE,
  transitionDurationMs: TRANSITION_DURATION_MS
};

const isObjectRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null;
};

const parseMessage = (value: string | ArrayBufferLike | Uint8Array): SyncMessage | null => {
  const raw =
    typeof value === "string"
      ? value
      : value instanceof Uint8Array
        ? new TextDecoder().decode(value)
        : new TextDecoder().decode(new Uint8Array(value));

  try {
    const parsed = JSON.parse(raw) as unknown;

    if (!isObjectRecord(parsed)) {
      return null;
    }

    if (typeof parsed.type !== "string") {
      return null;
    }

    if (!Object.hasOwn(parsed, "payload")) {
      return null;
    }

    return {
      type: parsed.type,
      payload: parsed.payload
    } satisfies SyncMessage;
  } catch {
    return null;
  }
};

const toTopic = (connectionType: ConnectionType): SyncTopic => {
  return connectionType === "display" ? DISPLAY_TOPIC : CONTROL_TOPIC;
};

const encodeMessage = (message: SyncMessage): string => JSON.stringify(message);

const createClientId = (): string => `client_${crypto.randomUUID()}`;

export interface SyncSocket {
  send(data: string | ArrayBuffer | Uint8Array): void;
  close(code?: number, reason?: string): void;
  raw?: {
    subscribe?(topic: string): void;
    unsubscribe?(topic: string): void;
  };
}

export interface ConnectionMeta {
  connectionType: ConnectionType;
  requestedClientId?: string;
}

interface ActiveConnection {
  clientId: string;
  connectionType: ConnectionType;
  socket: SyncSocket;
  socketKey: object;
  topic: SyncTopic;
}

export interface TrackedConnection {
  clientId: string;
  connectionType: ConnectionType;
  topic: SyncTopic;
}

export class WebSocketSyncEngine {
  private readonly connectionsByKey = new Map<object, ActiveConnection>();
  private readonly socketsByTopic = new Map<SyncTopic, Set<object>>();
  private readonly knownClientIds = new Set<string>();
  private liveState: LiveStatePayload = INITIAL_LIVE_STATE;

  public handleOpen(socket: SyncSocket, meta: ConnectionMeta): TrackedConnection {
    const clientId = meta.requestedClientId && meta.requestedClientId.trim() !== "" ? meta.requestedClientId : createClientId();
    const reconnected = this.knownClientIds.has(clientId);

    this.knownClientIds.add(clientId);

    const topic = toTopic(meta.connectionType);
    const socketKey = this.getSocketKey(socket);

    const connection: ActiveConnection = {
      clientId,
      connectionType: meta.connectionType,
      socket,
      socketKey,
      topic
    };

    this.connectionsByKey.set(socketKey, connection);

    const sockets = this.socketsByTopic.get(topic) ?? new Set<object>();
    sockets.add(socketKey);
    this.socketsByTopic.set(topic, sockets);

    socket.raw?.subscribe?.(topic);

    const connectPayload: DisplayConnectPayload = {
      clientId,
      connectionType: meta.connectionType,
      reconnected
    };

    this.sendToSocket(socket, {
      type: "display:connect",
      payload: connectPayload
    });

    this.sendToSocket(socket, {
      type: "live:state",
      payload: this.liveState
    });

    return {
      clientId,
      connectionType: meta.connectionType,
      topic
    };
  }

  public handleMessage(socket: SyncSocket, rawMessage: string | ArrayBufferLike | Uint8Array): void {
    const connection = this.connectionsByKey.get(this.getSocketKey(socket));

    if (!connection) {
      return;
    }

    const message = parseMessage(rawMessage);

    if (!message) {
      return;
    }

    if (message.type === "live:state") {
      if (this.isLiveStatePayload(message.payload)) {
        const normalized = this.normalizeLiveStatePayload(message.payload);
        this.liveState = normalized;

        const normalizedMessage: SyncTypedMessage<"live:state"> = {
          type: "live:state",
          payload: normalized
        };

        this.broadcastToTopic(DISPLAY_TOPIC, normalizedMessage);
        this.broadcastToTopic(CONTROL_TOPIC, normalizedMessage);
        return;
      }

      this.broadcastToTopic(DISPLAY_TOPIC, message);
      this.broadcastToTopic(CONTROL_TOPIC, message);
      return;
    }

    if (message.type === "slide:transition") {
      const room = this.extractTransitionRoom(message.payload);
      if (room) {
        const routedMessage: SyncMessage<"slide:transition"> = {
          type: "slide:transition",
          payload: this.extractTransitionData(message.payload)
        };

        this.broadcastToTopic(room, routedMessage);
        return;
      }
    }

    this.broadcastToTopic(connection.topic, message);
  }

  public handleClose(socket: SyncSocket): TrackedConnection | null {
    const socketKey = this.getSocketKey(socket);
    const connection = this.connectionsByKey.get(socketKey);

    if (!connection) {
      return null;
    }

    this.connectionsByKey.delete(socketKey);

    const sockets = this.socketsByTopic.get(connection.topic);
    sockets?.delete(socketKey);
    if (sockets && sockets.size === 0) {
      this.socketsByTopic.delete(connection.topic);
    }

    socket.raw?.unsubscribe?.(connection.topic);

    const disconnectPayload: DisplayDisconnectPayload = {
      clientId: connection.clientId,
      connectionType: connection.connectionType
    };

    this.broadcastToTopic(connection.topic, {
      type: "display:disconnect",
      payload: disconnectPayload
    });

    return {
      clientId: connection.clientId,
      connectionType: connection.connectionType,
      topic: connection.topic
    };
  }

  public setLiveState(state: LiveStatePayload): void {
    this.liveState = this.normalizeLiveStatePayload(state);
  }

  public getLiveState(): LiveStatePayload {
    return this.liveState;
  }

  public getConnections(): TrackedConnection[] {
    return [...this.connectionsByKey.values()].map((connection) => ({
      clientId: connection.clientId,
      connectionType: connection.connectionType,
      topic: connection.topic
    }));
  }

  private getSocketKey(socket: SyncSocket): object {
    return socket.raw ?? socket;
  }

  private sendToSocket(socket: SyncSocket, message: SyncMessage): void {
    socket.send(encodeMessage(message));
  }

  public broadcast(message: SyncMessage, topic?: SyncTopic): void {
    if (!topic) {
      this.broadcastToTopic(DISPLAY_TOPIC, message);
      this.broadcastToTopic(CONTROL_TOPIC, message);
      return;
    }

    this.broadcastToTopic(topic, message);
  }

  private broadcastToTopic(topic: SyncTopic, message: SyncMessage): void {
    const socketKeys = this.socketsByTopic.get(topic);

    if (!socketKeys || socketKeys.size === 0) {
      return;
    }

    const payload = encodeMessage(message);

    for (const socketKey of socketKeys) {
      const connection = this.connectionsByKey.get(socketKey);
      connection?.socket.send(payload);
    }
  }

  private isLiveStatePayload(payload: unknown): payload is LiveStatePayload {
    return (
      isObjectRecord(payload) &&
      (payload.state === "idle" || payload.state === "live") &&
      typeof payload.blanked === "boolean" &&
      Object.hasOwn(payload, "slide")
    );
  }

  private normalizeLiveStatePayload(state: LiveStatePayload): LiveStatePayload {
    return {
      ...state,
      transitionType:
        state.transitionType === "cut" ||
        state.transitionType === "fade" ||
        state.transitionType === "slide-left" ||
        state.transitionType === "slide-right"
          ? state.transitionType
          : DEFAULT_TRANSITION_TYPE,
      transitionDurationMs:
        typeof state.transitionDurationMs === "number" && Number.isFinite(state.transitionDurationMs)
          ? Math.max(0, Math.round(state.transitionDurationMs))
          : TRANSITION_DURATION_MS
    };
  }

  private extractTransitionRoom(payload: unknown): SyncTopic | null {
    if (!isObjectRecord(payload)) {
      return null;
    }

    const room = payload.room;

    if (room === "display") {
      return DISPLAY_TOPIC;
    }

    if (room === "control") {
      return CONTROL_TOPIC;
    }

    return null;
  }

  private extractTransitionData(payload: unknown): unknown {
    if (!isObjectRecord(payload)) {
      return payload;
    }

    if (!Object.hasOwn(payload, "data")) {
      return payload;
    }

    return payload.data;
  }
}

export const createIdleLiveState = (): LiveStatePayload => ({ ...INITIAL_LIVE_STATE });

export const createLiveStateMessage = (payload: LiveStatePayload): SyncTypedMessage<"live:state"> => ({
  type: "live:state",
  payload
});
