<script lang="ts">
  import TopNav from "$lib/components/TopNav.svelte";
  import LibraryPanel from "$lib/components/LibraryPanel.svelte";
  import ServiceBuilder from "$lib/components/ServiceBuilder.svelte";
  import PreviewPane from "$lib/components/PreviewPane.svelte";
  import LiveControls from "$lib/components/LiveControls.svelte";
  import type {
    ControlConnectionStatus,
    ControlLiveState,
    PluginSummary,
    ServiceItemSummary
  } from "$lib/types";

  const pluginEndpoint = "/api/plugins";
  const reconnectDelayMs = 1_500;

  const initialLiveState: ControlLiveState = {
    state: "idle",
    slide: null,
    blanked: false
  };

  const fallbackPlugin: PluginSummary = {
    id: "custom-slides",
    name: "custom-slides",
    version: "0.1.0",
    label: "Custom Slides",
    description: "Create text slides"
  };

  let plugins = $state<PluginSummary[]>([]);
  let selectedPluginId = $state<string | null>(null);
  let serviceItems = $state<ServiceItemSummary[]>([]);
  let connectionStatus = $state<ControlConnectionStatus>("connecting");
  let liveState = $state<ControlLiveState>(initialLiveState);

  let websocket: WebSocket | null = null;
  let reconnectTimer = $state<ReturnType<typeof setTimeout> | null>(null);

  const wsProtocol = $derived.by(() => (location.protocol === "https:" ? "wss:" : "ws:"));
  const wsUrl = $derived.by(() => `${wsProtocol}//${location.host}/ws`);
  const isConnected = $derived.by(() => connectionStatus === "connected");

  const loadPlugins = async () => {
    try {
      const response = await fetch(pluginEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch plugins (${response.status})`);
      }

      const payload = (await response.json()) as {
        plugins?: PluginSummary[];
      };

      const fetchedPlugins = payload.plugins ?? [];

      plugins = fetchedPlugins.length > 0 ? fetchedPlugins : [fallbackPlugin];
    } catch {
      plugins = [fallbackPlugin];
    }

    if (!selectedPluginId || !plugins.some((plugin) => plugin.id === selectedPluginId)) {
      selectedPluginId = plugins[0]?.id ?? null;
    }
  };

  const parseIncomingState = (payload: unknown): ControlLiveState | null => {
    if (typeof payload !== "object" || payload === null) {
      return null;
    }

    const candidate = payload as Record<string, unknown>;

    if (candidate.state !== "idle" && candidate.state !== "live") {
      return null;
    }

    if (typeof candidate.blanked !== "boolean") {
      return null;
    }

    return {
      state: candidate.state,
      slide: Object.hasOwn(candidate, "slide") ? candidate.slide : null,
      blanked: candidate.blanked
    };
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
        }
      }
    } catch {
      // Ignore malformed websocket frames
    }
  };

  const clearReconnectTimer = () => {
    if (reconnectTimer === null) {
      return;
    }

    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  };

  const scheduleReconnect = () => {
    if (reconnectTimer !== null) {
      return;
    }

    connectionStatus = "reconnecting";

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connectWebSocket();
    }, reconnectDelayMs);
  };

  const connectWebSocket = () => {
    clearReconnectTimer();

    if (websocket && websocket.readyState === WebSocket.OPEN) {
      return;
    }

    connectionStatus = "connecting";

    const socket = new WebSocket(wsUrl);
    websocket = socket;

    socket.addEventListener("open", () => {
      connectionStatus = "connected";
    });

    socket.addEventListener("message", (event) => {
      handleSocketMessage(event as MessageEvent<string>);
    });

    socket.addEventListener("close", () => {
      if (websocket === socket) {
        websocket = null;
      }

      scheduleReconnect();
    });

    socket.addEventListener("error", () => {
      connectionStatus = "disconnected";
    });
  };

  $effect(() => {
    void loadPlugins();
    connectWebSocket();

    return () => {
      clearReconnectTimer();

      if (websocket) {
        websocket.close();
        websocket = null;
      }
    };
  });
</script>

<svelte:head>
  <title>Worship Presenter Control Panel</title>
</svelte:head>

<div class="shell">
  <TopNav connectionStatus={connectionStatus} />

  <main class="layout">
    <LibraryPanel
      plugins={plugins}
      {selectedPluginId}
      onPluginSelect={(pluginId) => {
        selectedPluginId = pluginId;
      }}
    />

    <ServiceBuilder items={serviceItems} />

    <PreviewPane {liveState} />

    <LiveControls hasServiceItems={serviceItems.length > 0} isConnected={isConnected} />
  </main>
</div>

<style>
  :global(html, body) {
    margin: 0;
    min-height: 100%;
    background: #030712;
    color: #f8fafc;
    font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  }

  :global(*) {
    box-sizing: border-box;
  }

  .shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: linear-gradient(180deg, #020617 0%, #0b1022 100%);
  }

  .layout {
    flex: 1;
    display: grid;
    grid-template-columns: 1.15fr 1fr 1fr;
    grid-template-rows: minmax(0, 1fr) auto;
    grid-template-areas:
      "library service preview"
      "controls controls controls";
    gap: 0.85rem;
    padding: 0.85rem;
    min-height: 0;
  }

  :global(.library-panel) {
    grid-area: library;
  }

  :global([aria-label="Service builder panel"]) {
    grid-area: service;
  }

  :global([aria-label="Preview pane"]) {
    grid-area: preview;
  }

  :global([aria-label="Live controls panel"]) {
    grid-area: controls;
  }

  @media (max-width: 1100px) {
    .layout {
      grid-template-columns: 1fr 1fr;
      grid-template-areas:
        "library service"
        "preview preview"
        "controls controls";
    }
  }

  @media (max-width: 760px) {
    .layout {
      grid-template-columns: 1fr;
      grid-template-areas:
        "library"
        "service"
        "preview"
        "controls";
    }
  }
</style>
