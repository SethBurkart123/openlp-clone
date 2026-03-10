import type { ControlConnectionStatus, ControlLiveState } from "$lib/types";
import { reconnectDelayMs as defaultReconnectDelayMs } from "$lib/utils/constants";
import { generateUUID } from "$lib/utils/ids";
import { initialLiveState, parseIncomingState } from "$lib/utils/live-state";

const controlClientStorageKey = "worship-presenter.control-client-id";
const websocketOpenReadyState = 1;
const websocketClosedReadyState = 3;

type TimeoutHandle = ReturnType<typeof setTimeout>;

type StorageLike = Pick<Storage, "getItem" | "setItem">;

type LocationLike = Pick<Location, "host" | "protocol">;

type WebsocketListeners = {
  socket: WebSocket;
  open: EventListener;
  message: EventListener;
  close: EventListener;
  error: EventListener;
};

export interface ControlWebsocketStateOptions {
  onScreensChanged?: () => void | Promise<void>;
  createWebSocket?: (url: string) => WebSocket;
  storage?: StorageLike | null;
  location?: LocationLike;
  reconnectDelayMs?: number;
  setTimeoutFn?: typeof setTimeout;
  clearTimeoutFn?: typeof clearTimeout;
}

export interface ControlWebsocketState {
  connectionStatus: ControlConnectionStatus;
  liveState: ControlLiveState;
  readonly currentServiceId: string | null;
  readonly hasReceivedLiveState: boolean;
  readonly isLive: boolean;
  readonly isConnected: boolean;
  start: () => void;
  stop: () => void;
}

const resolveStorage = (storage?: StorageLike | null): StorageLike | null => {
  if (storage !== undefined) {
    return storage;
  }

  return typeof localStorage === "undefined" ? null : localStorage;
};

const getOrCreateControlClientId = (storage: StorageLike | null): string => {
  try {
    const existing = storage?.getItem(controlClientStorageKey);

    if (existing && existing.trim().length > 0) {
      return existing.trim();
    }
  } catch {
    // Fall back to a generated id below.
  }

  const created = `control-${generateUUID()}`;

  try {
    storage?.setItem(controlClientStorageKey, created);
  } catch {
    // Ignore storage write failures and return the generated id.
  }

  return created;
};

const buildWebsocketUrl = (currentLocation: LocationLike, storage: StorageLike | null): string => {
  const protocol = currentLocation.protocol === "https:" ? "wss:" : "ws:";
  const url = new URL(`${protocol}//${currentLocation.host}/ws`);
  url.searchParams.set("type", "control");
  url.searchParams.set("clientId", getOrCreateControlClientId(storage));
  return url.toString();
};

export const createControlWebsocketState = (
  options: ControlWebsocketStateOptions = {}
): ControlWebsocketState => {
  const storage = resolveStorage(options.storage);
  const createWebSocket = options.createWebSocket ?? ((url: string) => new WebSocket(url));
  const reconnectDelayMs = options.reconnectDelayMs ?? defaultReconnectDelayMs;
  const setTimeoutFn = options.setTimeoutFn ?? setTimeout;
  const clearTimeoutFn = options.clearTimeoutFn ?? clearTimeout;

  let connectionStatus = $state<ControlConnectionStatus>("connecting");
  let liveState = $state<ControlLiveState>(initialLiveState);
  let currentServiceId = $state<string | null>(initialLiveState.currentServiceId ?? null);
  let hasReceivedLiveState = $state(false);
  let isLive = $state(initialLiveState.state === "live");

  let websocket: WebSocket | null = null;
  let reconnectTimer: TimeoutHandle | null = null;
  let started = false;
  let listeners: WebsocketListeners | null = null;

  const detachListeners = (socket: WebSocket) => {
    if (!listeners || listeners.socket !== socket) {
      return;
    }

    socket.removeEventListener("open", listeners.open);
    socket.removeEventListener("message", listeners.message);
    socket.removeEventListener("close", listeners.close);
    socket.removeEventListener("error", listeners.error);
    listeners = null;
  };

  const clearReconnectTimer = () => {
    if (reconnectTimer === null) {
      return;
    }

    clearTimeoutFn(reconnectTimer);
    reconnectTimer = null;
  };

  const handleSocketMessage = (event: MessageEvent<string>) => {
    try {
      const parsed = JSON.parse(event.data) as {
        type?: string;
        payload?: unknown;
      };

      if (parsed.type === "live:state") {
        const nextState = parseIncomingState(parsed.payload);

        if (nextState) {
          liveState = nextState;
          currentServiceId = nextState.currentServiceId ?? null;
          hasReceivedLiveState = true;
          isLive = nextState.state === "live";
        }

        return;
      }

      if (parsed.type === "display:connect" || parsed.type === "display:disconnect") {
        void options.onScreensChanged?.();
      }
    } catch {
      // Ignore malformed websocket frames.
    }
  };

  const connectWebSocket = () => {
    if (!started) {
      return;
    }

    clearReconnectTimer();

    if (websocket && websocket.readyState === websocketOpenReadyState) {
      return;
    }

    const currentLocation = options.location ?? globalThis.location;

    if (!currentLocation) {
      return;
    }

    connectionStatus = "connecting";

    const socket = createWebSocket(buildWebsocketUrl(currentLocation, storage));
    websocket = socket;

    const open = () => {
      connectionStatus = "connected";
    };

    const message = (event: Event) => {
      handleSocketMessage(event as MessageEvent<string>);
    };

    const close = () => {
      detachListeners(socket);

      if (websocket === socket) {
        websocket = null;
      }

      if (!started) {
        return;
      }

      if (reconnectTimer !== null) {
        return;
      }

      connectionStatus = "reconnecting";
      reconnectTimer = setTimeoutFn(() => {
        reconnectTimer = null;
        connectWebSocket();
      }, reconnectDelayMs);
    };

    const error = () => {
      connectionStatus = "disconnected";
    };

    listeners = {
      socket,
      open,
      message,
      close,
      error
    };

    socket.addEventListener("open", open);
    socket.addEventListener("message", message);
    socket.addEventListener("close", close);
    socket.addEventListener("error", error);
  };

  const start = () => {
    started = true;
    connectWebSocket();
  };

  const stop = () => {
    started = false;
    connectionStatus = "disconnected";
    clearReconnectTimer();

    const socket = websocket;
    websocket = null;

    if (!socket) {
      return;
    }

    detachListeners(socket);

    if (socket.readyState !== websocketClosedReadyState) {
      socket.close();
    }
  };

  return {
    get connectionStatus() {
      return connectionStatus;
    },
    get liveState() {
      return liveState;
    },
    set liveState(value: ControlLiveState) {
      liveState = value;
      currentServiceId = value.currentServiceId ?? null;
      isLive = value.state === "live";
    },
    get currentServiceId() {
      return currentServiceId;
    },
    get hasReceivedLiveState() {
      return hasReceivedLiveState;
    },
    get isLive() {
      return isLive;
    },
    get isConnected() {
      return connectionStatus === "connected";
    },
    start,
    stop
  };
};
