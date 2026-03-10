import { DEFAULT_TRANSITION_TYPE, TRANSITION_DURATION_MS } from "@worship-presenter/core";
import type {
  ConnectionType,
  DisplayConnectPayload,
  DisplayDisconnectPayload,
  LiveStatePayload,
  ScreenConnectionStatus,
  SyncMessage,
  SyncTypedMessage,
  ViewTemplate
} from "@worship-presenter/core";
import type { PersistedScreenRecord, ScreenStore } from "../screens/store";
import { createInMemoryScreenStore } from "../screens/store";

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

const parseScreenIdFromClientId = (clientId: string): string => {
  const trimmed = clientId.trim();

  if (trimmed.length === 0) {
    return createClientId();
  }

  return trimmed;
};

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

export interface ScreenRecord {
  screenId: string;
  screenName: string;
  assignedTemplate: string;
  connectionStatus: ScreenConnectionStatus;
  clientId: string | null;
}

export interface SyncViewTemplateRegistry {
  hasTemplate(templateId: string): boolean;
  getTemplate(templateId: string): ViewTemplate | null;
}

interface TrackedScreenRecord extends ScreenRecord {
  displayNumber: number;
}

interface ActiveConnection {
  clientId: string;
  connectionType: ConnectionType;
  socket: SyncSocket;
  socketKey: object;
  topic: SyncTopic;
  screenId: string | null;
}

export interface TrackedConnection {
  clientId: string;
  connectionType: ConnectionType;
  topic: SyncTopic;
  screenId: string | null;
}

export interface WebSocketSyncEngineOptions {
  screenStore?: ScreenStore;
}

export class WebSocketSyncEngine {
  private readonly connectionsByKey = new Map<object, ActiveConnection>();
  private readonly socketsByTopic = new Map<SyncTopic, Set<object>>();
  private readonly knownClientIds = new Set<string>();
  private readonly knownScreens = new Map<string, TrackedScreenRecord>();
  private readonly screenStore: ScreenStore;
  private templateRegistry: SyncViewTemplateRegistry | null = null;
  private liveState: LiveStatePayload = INITIAL_LIVE_STATE;
  private nextDisplayNumber = 1;

  public constructor(options: WebSocketSyncEngineOptions = {}) {
    this.screenStore = options.screenStore ?? createInMemoryScreenStore();
    this.nextDisplayNumber = this.screenStore.getNextDisplayNumber();
  }

  public handleOpen(socket: SyncSocket, meta: ConnectionMeta): TrackedConnection {
    const clientId = meta.requestedClientId && meta.requestedClientId.trim() !== "" ? meta.requestedClientId : createClientId();
    const reconnected = this.knownClientIds.has(clientId);

    this.knownClientIds.add(clientId);

    const topic = toTopic(meta.connectionType);
    const socketKey = this.getSocketKey(socket);
    const screenRecord = this.syncScreenOnConnect(meta.connectionType, clientId);

    const connection: ActiveConnection = {
      clientId,
      connectionType: meta.connectionType,
      socket,
      socketKey,
      topic,
      screenId: screenRecord?.screenId ?? null
    };

    this.connectionsByKey.set(socketKey, connection);

    const sockets = this.socketsByTopic.get(topic) ?? new Set<object>();
    sockets.add(socketKey);
    this.socketsByTopic.set(topic, sockets);

    socket.raw?.subscribe?.(topic);

    const connectPayload: DisplayConnectPayload = {
      clientId,
      connectionType: meta.connectionType,
      reconnected,
      ...(screenRecord
        ? {
            screen: {
              screenId: screenRecord.screenId,
              screenName: screenRecord.screenName,
              assignedTemplate: screenRecord.assignedTemplate,
              connectionStatus: screenRecord.connectionStatus
            }
          }
        : {})
    };

    const connectMessage: SyncTypedMessage<"display:connect"> = {
      type: "display:connect",
      payload: connectPayload
    };

    this.sendToSocket(socket, connectMessage);

    if (meta.connectionType === "display") {
      this.broadcastToTopic(CONTROL_TOPIC, connectMessage);
    }

    this.sendToSocket(socket, {
      type: "live:state",
      payload: this.buildLiveStateForConnection(connection)
    });

    return {
      clientId,
      connectionType: meta.connectionType,
      topic,
      screenId: connection.screenId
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

    const screenRecord = this.syncScreenOnDisconnect(connection);

    const disconnectPayload: DisplayDisconnectPayload = {
      clientId: connection.clientId,
      connectionType: connection.connectionType,
      ...(screenRecord
        ? {
            screen: {
              screenId: screenRecord.screenId,
              screenName: screenRecord.screenName,
              assignedTemplate: screenRecord.assignedTemplate,
              connectionStatus: screenRecord.connectionStatus
            }
          }
        : {})
    };

    const disconnectMessage: SyncTypedMessage<"display:disconnect"> = {
      type: "display:disconnect",
      payload: disconnectPayload
    };

    this.broadcastToTopic(connection.topic, disconnectMessage);

    if (connection.connectionType === "display") {
      this.broadcastToTopic(CONTROL_TOPIC, disconnectMessage);
    }

    return {
      clientId: connection.clientId,
      connectionType: connection.connectionType,
      topic: connection.topic,
      screenId: connection.screenId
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
      topic: connection.topic,
      screenId: connection.screenId
    }));
  }

  public getScreens(): ScreenRecord[] {
    return [...this.knownScreens.values()].map((screen) => this.toPublicScreenRecord(screen));
  }

  public getScreen(screenId: string): ScreenRecord | null {
    const existing = this.knownScreens.get(screenId);
    return existing ? this.toPublicScreenRecord(existing) : null;
  }

  public setTemplateRegistry(registry: SyncViewTemplateRegistry): void {
    this.templateRegistry = registry;
  }

  public updateScreenTemplate(screenId: string, assignedTemplate: string): ScreenRecord | null {
    const existing = this.knownScreens.get(screenId);

    if (!existing) {
      return null;
    }

    const normalizedTemplate = assignedTemplate.trim();

    if (normalizedTemplate.length === 0) {
      return null;
    }

    if (this.templateRegistry && !this.templateRegistry.hasTemplate(normalizedTemplate)) {
      return null;
    }

    const updated: TrackedScreenRecord = {
      ...existing,
      assignedTemplate: normalizedTemplate
    };

    this.knownScreens.set(screenId, updated);
    this.persistScreen(updated);
    this.pushLiveStateToScreen(updated.screenId);
    return this.toPublicScreenRecord(updated);
  }

  public updateScreenName(screenId: string, screenName: string): ScreenRecord | null {
    const existing = this.knownScreens.get(screenId);

    if (!existing) {
      return null;
    }

    const normalizedName = screenName.trim();

    if (normalizedName.length === 0) {
      return null;
    }

    const updated: TrackedScreenRecord = {
      ...existing,
      screenName: normalizedName
    };

    this.knownScreens.set(screenId, updated);
    this.persistScreen(updated);
    this.pushLiveStateToScreen(updated.screenId);
    return this.toPublicScreenRecord(updated);
  }

  private allocateDisplayNumber(): number {
    const displayNumber = this.nextDisplayNumber;
    this.nextDisplayNumber += 1;
    return displayNumber;
  }

  private generateFriendlyDisplayName(displayNumber: number): string {
    return `Display ${displayNumber}`;
  }

  private syncScreenOnConnect(connectionType: ConnectionType, clientId: string): ScreenRecord | null {
    if (connectionType !== "display") {
      return null;
    }

    const screenId = parseScreenIdFromClientId(clientId);
    const existing = this.knownScreens.get(screenId);
    const persisted = existing ? null : this.screenStore.getScreen(screenId);
    const displayNumber = existing?.displayNumber ?? persisted?.displayNumber ?? this.allocateDisplayNumber();

    const activeConnection = [...this.connectionsByKey.values()].find(
      (candidate) => candidate.connectionType === "display" && candidate.screenId === screenId
    );

    const next: TrackedScreenRecord = {
      screenId,
      screenName: existing?.screenName ?? persisted?.screenName ?? this.generateFriendlyDisplayName(displayNumber),
      assignedTemplate: existing?.assignedTemplate ?? persisted?.assignedTemplate ?? "main-projector",
      connectionStatus: "online",
      clientId,
      displayNumber
    };

    this.knownScreens.set(screenId, next);
    this.persistScreen(next);

    if (activeConnection) {
      activeConnection.screenId = screenId;
      activeConnection.clientId = clientId;
    }

    return this.toPublicScreenRecord(next);
  }

  private syncScreenOnDisconnect(connection: ActiveConnection): ScreenRecord | null {
    if (connection.connectionType !== "display" || !connection.screenId) {
      return null;
    }

    const existing = this.knownScreens.get(connection.screenId);

    if (!existing) {
      return null;
    }

    const activeConnection = [...this.connectionsByKey.values()].find(
      (candidate) =>
        candidate.connectionType === "display" &&
        candidate.screenId === connection.screenId &&
        candidate.socketKey !== connection.socketKey
    );

    const next: TrackedScreenRecord = {
      ...existing,
      connectionStatus: activeConnection ? "online" : "offline",
      clientId: activeConnection?.clientId ?? null
    };

    this.knownScreens.set(connection.screenId, next);
    return this.toPublicScreenRecord(next);
  }

  private persistScreen(screen: TrackedScreenRecord): void {
    const persisted: PersistedScreenRecord = {
      screenId: screen.screenId,
      screenName: screen.screenName,
      assignedTemplate: screen.assignedTemplate,
      displayNumber: screen.displayNumber
    };

    this.screenStore.saveScreen(persisted);
  }

  private toPublicScreenRecord(screen: TrackedScreenRecord): ScreenRecord {
    return {
      screenId: screen.screenId,
      screenName: screen.screenName,
      assignedTemplate: screen.assignedTemplate,
      connectionStatus: screen.connectionStatus,
      clientId: screen.clientId
    };
  }

  private attachRenderHints(slidePayload: unknown, screen: ScreenRecord): unknown {
    if (!isObjectRecord(slidePayload)) {
      return slidePayload;
    }

    const existingHints = isObjectRecord(slidePayload.renderHints)
      ? (slidePayload.renderHints as Record<string, unknown>)
      : {};

    return {
      ...slidePayload,
      renderHints: {
        ...existingHints,
        screenId: screen.screenId,
        screenName: screen.screenName,
        templateId: screen.assignedTemplate,
        assignedTemplate: screen.assignedTemplate
      }
    };
  }

  private renderSlideForTemplate(
    liveState: LiveStatePayload,
    screen: ScreenRecord,
    slidePayload: unknown,
    nextSlidePayload: unknown
  ): unknown {
    if (!this.templateRegistry || !isObjectRecord(slidePayload)) {
      return slidePayload;
    }

    const template =
      this.templateRegistry.getTemplate(screen.assignedTemplate) ?? this.templateRegistry.getTemplate("main-projector");

    if (!template) {
      return slidePayload;
    }

    const html = template.render(slidePayload, {
      nextSlide: nextSlidePayload,
      liveState,
      screenId: screen.screenId,
      screenName: screen.screenName
    });

    const contentRecord = isObjectRecord(slidePayload.content)
      ? (slidePayload.content as Record<string, unknown>)
      : {};

    return {
      ...slidePayload,
      html,
      content: {
        ...contentRecord,
        html
      }
    };
  }

  private buildLiveStateForConnection(connection: ActiveConnection): LiveStatePayload {
    if (connection.connectionType !== "display" || !connection.screenId) {
      return this.liveState;
    }

    const screen = this.knownScreens.get(connection.screenId);

    if (!screen) {
      return this.liveState;
    }

    const base: LiveStatePayload = {
      ...this.liveState,
      slide: this.attachRenderHints(this.liveState.slide, screen)
    };

    let nextSlideWithHints: unknown = null;

    if (Object.hasOwn(this.liveState, "nextSlide")) {
      nextSlideWithHints = this.attachRenderHints(this.liveState.nextSlide, screen);
      base.nextSlide = nextSlideWithHints;
    }

    if (!isObjectRecord(base.slide)) {
      return base;
    }

    return {
      ...base,
      slide: this.renderSlideForTemplate(base, screen, base.slide, nextSlideWithHints)
    };
  }

  private pushLiveStateToScreen(screenId: string): void {
    for (const connection of this.connectionsByKey.values()) {
      if (connection.connectionType !== "display" || connection.screenId !== screenId) {
        continue;
      }

      const message: SyncTypedMessage<"live:state"> = {
        type: "live:state",
        payload: this.buildLiveStateForConnection(connection)
      };

      this.sendToSocket(connection.socket, message);
    }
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

    if (topic === DISPLAY_TOPIC && message.type === "live:state") {
      for (const socketKey of socketKeys) {
        const connection = this.connectionsByKey.get(socketKey);

        if (!connection) {
          continue;
        }

        const payload =
          connection.connectionType === "display"
            ? this.buildLiveStateForConnection(connection)
            : this.liveState;

        const liveStateMessage: SyncTypedMessage<"live:state"> = {
          type: "live:state",
          payload
        };

        this.sendToSocket(connection.socket, liveStateMessage);
      }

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
