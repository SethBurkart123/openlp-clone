<script lang="ts">
  import TopNav from "$lib/components/TopNav.svelte";
  import LibraryPanel from "$lib/components/LibraryPanel.svelte";
  import ServiceBuilder from "$lib/components/ServiceBuilder.svelte";
  import PreviewPane from "$lib/components/PreviewPane.svelte";
  import LiveControls from "$lib/components/LiveControls.svelte";
  import type {
    AddToServiceInput,
    ControlConnectionStatus,
    ControlLiveState,
    LibraryItemSummary,
    PluginSummary,
    ServiceItemSummary,
    ServiceSummary,
    ServiceWithItems
  } from "$lib/types";

  const pluginEndpoint = "/api/plugins";
  const servicesEndpoint = "/api/services";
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

  const defaultLibraryTitlesByPlugin: Record<string, string[]> = {
    "custom-slides": ["Welcome", "Announcements", "Benediction"],
    songs: ["Amazing Grace", "How Great Is Our God", "Doxology"],
    images: ["Sunrise Background", "Cross Image", "Landscape"],
    media: ["Intro Video", "Countdown", "Closing Audio"]
  };

  let plugins = $state<PluginSummary[]>([]);
  let selectedPluginId = $state<string | null>(null);
  let libraryItemsByPlugin = $state<Record<string, LibraryItemSummary[]>>({});

  let currentService = $state<ServiceSummary | null>(null);
  let serviceItems = $state<ServiceItemSummary[]>([]);
  let selectedServiceItemId = $state<string | null>(null);

  let isCreatingService = $state(false);
  let addingContentId = $state<string | null>(null);
  let serviceMessage = $state<string | null>(null);

  let contentTitleById = $state<Record<string, string>>({});

  let connectionStatus = $state<ControlConnectionStatus>("connecting");
  let liveState = $state<ControlLiveState>(initialLiveState);

  let websocket: WebSocket | null = null;
  let reconnectTimer = $state<ReturnType<typeof setTimeout> | null>(null);

  const wsProtocol = $derived.by(() => (location.protocol === "https:" ? "wss:" : "ws:"));
  const wsUrl = $derived.by(() => `${wsProtocol}//${location.host}/ws`);
  const isConnected = $derived.by(() => connectionStatus === "connected");

  const mapServiceItem = (item: ServiceItemSummary): ServiceItemSummary => {
    return {
      ...item,
      title: contentTitleById[item.contentId] ?? item.contentId
    };
  };

  const buildLibraryItemsForPlugin = (plugin: PluginSummary): LibraryItemSummary[] => {
    const predefinedTitles = defaultLibraryTitlesByPlugin[plugin.id] ?? [
      `${plugin.label} Item 1`,
      `${plugin.label} Item 2`
    ];

    return predefinedTitles.map((title, index) => ({
      id: `${plugin.id}:${index + 1}`,
      title,
      pluginType: plugin.id
    }));
  };

  const refreshLibraryItems = (nextPlugins: PluginSummary[]) => {
    const nextItems: Record<string, LibraryItemSummary[]> = {};

    nextPlugins.forEach((plugin) => {
      nextItems[plugin.id] = libraryItemsByPlugin[plugin.id] ?? buildLibraryItemsForPlugin(plugin);
    });

    libraryItemsByPlugin = nextItems;

    const nextTitles = { ...contentTitleById };

    Object.values(nextItems)
      .flat()
      .forEach((item) => {
        nextTitles[item.id] = item.title;
      });

    contentTitleById = nextTitles;
  };

  const readJson = async <T>(response: Response): Promise<T> => {
    return (await response.json()) as T;
  };

  const loadService = async (serviceId: string) => {
    const response = await fetch(`${servicesEndpoint}/${serviceId}`, {
      headers: {
        accept: "application/json"
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to load service (${response.status})`);
    }

    const payload = await readJson<ServiceWithItems>(response);

    currentService = {
      id: payload.id,
      name: payload.name,
      createdAt: payload.createdAt,
      updatedAt: payload.updatedAt
    };

    serviceItems = payload.items
      .sort((left, right) => left.order - right.order)
      .map((item) => mapServiceItem(item));

    if (serviceItems.length === 0) {
      selectedServiceItemId = null;
      return;
    }

    if (!selectedServiceItemId || !serviceItems.some((item) => item.id === selectedServiceItemId)) {
      selectedServiceItemId = serviceItems[0]?.id ?? null;
    }
  };

  const createService = async () => {
    if (isCreatingService) {
      return;
    }

    isCreatingService = true;

    try {
      const serviceName = `Service ${new Date().toLocaleDateString()}`;
      const response = await fetch(servicesEndpoint, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          name: serviceName
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to create service (${response.status})`);
      }

      const created = await readJson<ServiceSummary>(response);

      await loadService(created.id);
      serviceMessage = `Created ${created.name}.`;
    } catch {
      serviceMessage = "Could not create a service. Please try again.";
    } finally {
      isCreatingService = false;
    }
  };

  const ensureService = async (): Promise<ServiceSummary | null> => {
    if (currentService) {
      return currentService;
    }

    await createService();

    return currentService;
  };

  const addItemToService = async (input: AddToServiceInput) => {
    const ensuredService = await ensureService();

    if (!ensuredService) {
      serviceMessage = "Create a service first to add items.";
      return;
    }

    addingContentId = input.contentId;
    serviceMessage = null;

    try {
      const response = await fetch(`${servicesEndpoint}/${ensuredService.id}/items`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          pluginType: input.pluginType,
          contentId: input.contentId
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to add service item (${response.status})`);
      }

      contentTitleById = {
        ...contentTitleById,
        [input.contentId]: input.title
      };

      await loadService(ensuredService.id);
      serviceMessage = `Added ${input.title} to service.`;
    } catch {
      serviceMessage = "Could not add this item to the service.";
    } finally {
      addingContentId = null;
    }
  };

  const moveServiceItem = async (itemId: string, direction: "up" | "down") => {
    if (!currentService) {
      return;
    }

    const currentIndex = serviceItems.findIndex((item) => item.id === itemId);

    if (currentIndex < 0) {
      return;
    }

    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;

    if (targetIndex < 0 || targetIndex >= serviceItems.length) {
      return;
    }

    const nextOrder = [...serviceItems];
    const [moved] = nextOrder.splice(currentIndex, 1);

    if (!moved) {
      return;
    }

    nextOrder.splice(targetIndex, 0, moved);

    try {
      const response = await fetch(`${servicesEndpoint}/${currentService.id}/items/reorder`, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          itemIds: nextOrder.map((item) => item.id)
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to reorder items (${response.status})`);
      }

      await loadService(currentService.id);
    } catch {
      serviceMessage = "Could not reorder service items.";
    }
  };

  const removeServiceItem = async (itemId: string) => {
    if (!currentService) {
      return;
    }

    const item = serviceItems.find((candidate) => candidate.id === itemId);

    if (!item) {
      return;
    }

    if (!window.confirm(`Remove \"${item.title}\" from this service?`)) {
      return;
    }

    try {
      const response = await fetch(`${servicesEndpoint}/${currentService.id}/items/${itemId}`, {
        method: "DELETE",
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to remove service item (${response.status})`);
      }

      await loadService(currentService.id);
      serviceMessage = `Removed ${item.title}.`;
    } catch {
      serviceMessage = "Could not remove this service item.";
    }
  };

  const handleGoLive = () => {
    if (!serviceItems.length) {
      serviceMessage = "Add items to your service before going live.";
      return;
    }

    serviceMessage = "Live controls will activate once the live engine feature is enabled.";
  };

  const handlePrevious = () => {
    serviceMessage = "Previous control will activate once the live engine feature is enabled.";
  };

  const handleNext = () => {
    serviceMessage = "Next control will activate once the live engine feature is enabled.";
  };

  const handleBlank = () => {
    serviceMessage = "Blank control will activate once the live engine feature is enabled.";
  };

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

    refreshLibraryItems(plugins);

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
      {libraryItemsByPlugin}
      {addingContentId}
      onPluginSelect={(pluginId) => {
        selectedPluginId = pluginId;
      }}
      onAddToService={addItemToService}
    />

    <section class="service-column" aria-label="Service management panel">
      <div class="service-toolbar">
        <div>
          <h2>Current Service</h2>
          <p>
            {#if currentService}
              {currentService.name}
            {:else}
              No service created yet.
            {/if}
          </p>
        </div>
        <button type="button" disabled={isCreatingService} onclick={createService}>
          {isCreatingService ? "Creating..." : "Create Service"}
        </button>
      </div>

      {#if serviceMessage}
        <p class="service-message">{serviceMessage}</p>
      {/if}

      <ServiceBuilder
        items={serviceItems}
        selectedItemId={selectedServiceItemId}
        onSelectItem={(itemId) => {
          selectedServiceItemId = itemId;
        }}
        onMoveItem={moveServiceItem}
        onRemoveItem={removeServiceItem}
      />
    </section>

    <PreviewPane {liveState} />

    <LiveControls
      hasServiceItems={serviceItems.length > 0}
      isConnected={isConnected}
      onGoLive={handleGoLive}
      onPrevious={handlePrevious}
      onNext={handleNext}
      onBlank={handleBlank}
    />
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

  .service-column {
    grid-area: service;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .service-toolbar {
    border: 1px solid #1f2937;
    border-radius: 0.75rem;
    padding: 0.7rem 0.8rem;
    background: #111827;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .service-toolbar h2 {
    margin: 0;
    font-size: 0.92rem;
    color: #e2e8f0;
  }

  .service-toolbar p {
    margin: 0.2rem 0 0;
    color: #94a3b8;
    font-size: 0.8rem;
  }

  .service-toolbar button {
    border: 1px solid #0f766e;
    border-radius: 0.5rem;
    background: #14b8a6;
    color: #042f2e;
    font: inherit;
    font-size: 0.82rem;
    font-weight: 600;
    padding: 0.4rem 0.7rem;
    cursor: pointer;
    white-space: nowrap;
  }

  .service-toolbar button:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  .service-message {
    margin: 0;
    border: 1px solid #334155;
    border-radius: 0.5rem;
    background: #0f172a;
    color: #cbd5e1;
    font-size: 0.8rem;
    padding: 0.45rem 0.6rem;
  }

  :global([aria-label="Service builder panel"]) {
    flex: 1;
    min-height: 0;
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

    .service-toolbar {
      flex-direction: column;
      align-items: stretch;
    }
  }
</style>
