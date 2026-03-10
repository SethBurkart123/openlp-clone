import type {
  AddToServiceInput,
  PersistedServicePreview,
  SavedServiceSummary,
  ServiceItemSummary,
  ServiceItemsSnapshot,
  ServiceSummary,
  ServiceWithItems,
  ThemeSummary
} from "$lib/types";
import { servicesEndpoint } from "$lib/utils/constants";
import { parseErrorMessage, readJsonSafely } from "$lib/utils/http";
import { isTempLibraryId } from "$lib/utils/media";
import {
  formatSavedAt,
  mapServiceItem,
  parsePersistedServicePreview,
  parseSavedServiceSummary,
  parseServiceItemRecord,
  parseServiceSummary,
  parseServiceSummaryFromHeaders
} from "$lib/utils/service";
import { isObjectRecord } from "$lib/utils/guards";

type FetchLike = typeof fetch;

export interface ServiceStateOptions {
  fetchFn?: FetchLike;
  setMessage?: (message: string | null) => void;
  getContentTitleById?: () => Record<string, string>;
  setAddingContentId?: (value: string | null) => void;
  registerContentTitle?: (input: { pluginType: string; contentId: string; title: string }) => void;
  registerPreviewTitles?: (preview: PersistedServicePreview) => void;
  openConfirmation?: (action: { type: "remove-service-item"; itemId: string; title: string }) => void;
}

export interface ServiceState {
  currentService: ServiceSummary | null;
  serviceItems: ServiceItemSummary[];
  selectedServiceItemId: string | null;
  isCreatingService: boolean;
  removingServiceItemId: string | null;
  serviceSaving: boolean;
  serviceLoading: boolean;
  savedServicesLoading: boolean;
  savedServices: SavedServiceSummary[];
  selectedSavedFileName: string | null;
  loadPreview: PersistedServicePreview | null;
  loadDialogOpen: boolean;
  saveConfirmationMessage: string | null;
  loadConfirmationMessage: string | null;
  serviceMessage: string | null;
  themeUpdatingItemId: string | null;
  loadService: (serviceId: string) => Promise<ServiceWithItems>;
  createService: () => Promise<ServiceSummary | null>;
  addItemToService: (input: AddToServiceInput) => Promise<void>;
  moveServiceItem: (itemId: string, direction: "up" | "down") => Promise<void>;
  removeServiceItem: (itemId: string) => void;
  confirmRemoveServiceItem: (itemId: string, title: string) => Promise<void>;
  updateServiceItemTheme: (itemId: string, themeId: string | null) => Promise<void>;
  saveCurrentService: () => Promise<void>;
  openLoadDialog: () => Promise<void>;
  closeLoadDialog: () => void;
  handleSavedFileSelection: (fileName: string) => Promise<void>;
  confirmLoadService: () => Promise<void>;
  handleGlobalKeydown: (event: KeyboardEvent) => void;
  handleSelectServiceItem: (itemId: string, jumpToLiveItem?: (itemId: string) => void, isLive?: boolean) => void;
  refreshSavedServices: () => Promise<SavedServiceSummary[]>;
  formatSavedAt: typeof formatSavedAt;
}

export const createServiceState = (options: ServiceStateOptions = {}): ServiceState => {
  const fetchFn = options.fetchFn ?? fetch;
  const setMessage = options.setMessage ?? (() => undefined);
  const getContentTitleById = options.getContentTitleById ?? (() => ({}));
  const setAddingContentId = options.setAddingContentId ?? (() => undefined);
  const registerContentTitle = options.registerContentTitle ?? (() => undefined);
  const registerPreviewTitles = options.registerPreviewTitles ?? (() => undefined);
  const openConfirmation = options.openConfirmation ?? (() => undefined);

  let currentService = $state<ServiceSummary | null>(null);
  let serviceItems = $state<ServiceItemSummary[]>([]);
  let selectedServiceItemId = $state<string | null>(null);
  let isCreatingService = $state(false);
  let removingServiceItemId = $state<string | null>(null);
  let serviceSaving = $state(false);
  let serviceLoading = $state(false);
  let savedServicesLoading = $state(false);
  let savedServices = $state<SavedServiceSummary[]>([]);
  let selectedSavedFileName = $state<string | null>(null);
  let loadPreview = $state<PersistedServicePreview | null>(null);
  let loadDialogOpen = $state(false);
  let saveConfirmationMessage = $state<string | null>(null);
  let loadConfirmationMessage = $state<string | null>(null);
  let serviceMessage = $state<string | null>(null);
  let themeUpdatingItemId = $state<string | null>(null);

  const fetchLatestServiceSummary = async (): Promise<ServiceSummary | null> => {
    try {
      const latestResponse = await fetchFn(`${servicesEndpoint}/latest`, {
        headers: {
          accept: "application/json"
        }
      });

      if (latestResponse.ok) {
        const latestPayload = await readJsonSafely(latestResponse);
        const latest = parseServiceSummary(latestPayload);

        if (latest) {
          return latest;
        }
      }

      const listResponse = await fetchFn(`${servicesEndpoint}?limit=1`, {
        headers: {
          accept: "application/json"
        }
      });

      if (!listResponse.ok) {
        return null;
      }

      const listPayload = (await readJsonSafely(listResponse)) as { services?: unknown[] } | null;

      if (!listPayload || !Array.isArray(listPayload.services)) {
        return null;
      }

      const [first] = listPayload.services;
      return parseServiceSummary(first);
    } catch {
      return null;
    }
  };

  const loadService = async (serviceId: string): Promise<ServiceWithItems> => {
    const response = await fetchFn(`${servicesEndpoint}/${serviceId}`, {
      headers: {
        accept: "application/json"
      }
    });

    if (!response.ok) {
      const errorMessage = await parseErrorMessage(response, `Failed to load service (${response.status})`);
      throw new Error(errorMessage);
    }

    const payload = await readJsonSafely(response);

    if (!isObjectRecord(payload)) {
      throw new Error("Service loaded, but response payload was malformed.");
    }

    const summary = parseServiceSummary(payload);

    if (!summary) {
      throw new Error("Service loaded, but core service metadata was malformed.");
    }

    const rawItems: unknown[] = Array.isArray(payload.items) ? payload.items : [];
    const parsedItems = rawItems
      .map((item) => parseServiceItemRecord(item))
      .filter((item): item is ServiceItemSummary => item !== null)
      .sort((left, right) => left.order - right.order)
      .map((item) => mapServiceItem(item, getContentTitleById()));

    currentService = summary;
    serviceItems = parsedItems;

    if (serviceItems.length === 0) {
      selectedServiceItemId = null;
    } else if (!selectedServiceItemId || !serviceItems.some((item) => item.id === selectedServiceItemId)) {
      selectedServiceItemId = serviceItems[0]?.id ?? null;
    }

    return {
      ...summary,
      items: parsedItems
    };
  };

  const createService = async (): Promise<ServiceSummary | null> => {
    if (isCreatingService) {
      return currentService;
    }

    isCreatingService = true;

    try {
      const serviceName = `Service ${new Date().toLocaleDateString()}`;

      let response: Response;

      try {
        response = await fetchFn(servicesEndpoint, {
          method: "POST",
          headers: {
            accept: "application/json",
            "content-type": "application/json"
          },
          body: JSON.stringify({
            name: serviceName
          })
        });
      } catch {
        serviceMessage = "Could not reach the server to create a service. Check your connection and try again.";
        return null;
      }

      if (!response.ok) {
        serviceMessage = await parseErrorMessage(response, `Could not create a service (${response.status}).`);
        return null;
      }

      const createdPayload = await readJsonSafely(response);
      const created = parseServiceSummary(createdPayload) ?? parseServiceSummaryFromHeaders(response);
      const resolvedCreated = created ?? (await fetchLatestServiceSummary());

      if (!resolvedCreated) {
        serviceMessage = "Service was created, but loading it failed. Please refresh and try again.";
        return null;
      }

      try {
        await loadService(resolvedCreated.id);
        serviceMessage = `Created ${resolvedCreated.name}.`;
        return resolvedCreated;
      } catch {
        currentService = resolvedCreated;
        serviceItems = [];
        selectedServiceItemId = null;
        serviceMessage = `Created ${resolvedCreated.name}, but loading its items failed. Try reloading the service.`;
        return resolvedCreated;
      }
    } catch (error) {
      serviceMessage =
        error instanceof Error
          ? `Could not create a service. ${error.message}`
          : "Could not create a service. Please try again.";
      return null;
    } finally {
      isCreatingService = false;
    }
  };

  const refreshSavedServices = async (): Promise<SavedServiceSummary[]> => {
    savedServicesLoading = true;

    try {
      const response = await fetchFn(`${servicesEndpoint}/saved`, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to load saved services (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = (await readJsonSafely(response)) as { files?: unknown[] } | null;
      const parsed = Array.isArray(payload?.files)
        ? payload.files.map((entry) => parseSavedServiceSummary(entry)).filter((entry): entry is SavedServiceSummary => entry !== null)
        : [];

      savedServices = parsed;

      if (selectedSavedFileName && !parsed.some((entry) => entry.fileName === selectedSavedFileName)) {
        selectedSavedFileName = null;
      }

      return parsed;
    } finally {
      savedServicesLoading = false;
    }
  };

  const previewSavedService = async (fileName: string): Promise<PersistedServicePreview | null> => {
    const response = await fetchFn(`${servicesEndpoint}/load`, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json"
      },
      body: JSON.stringify({
        fileName,
        dryRun: true
      })
    });

    if (!response.ok) {
      const errorMessage = await parseErrorMessage(response, `Failed to preview saved service (${response.status})`);
      throw new Error(errorMessage);
    }

    const payload = (await readJsonSafely(response)) as { preview?: unknown } | null;
    const parsed = parsePersistedServicePreview(payload?.preview);

    if (!parsed) {
      throw new Error("Saved service preview was malformed.");
    }

    return parsed;
  };

  const saveCurrentService = async () => {
    if (serviceSaving) {
      return;
    }

    if (!currentService) {
      serviceMessage = "Create a service before saving.";
      return;
    }

    serviceSaving = true;
    serviceMessage = null;
    saveConfirmationMessage = null;

    try {
      const response = await fetchFn(`${servicesEndpoint}/${currentService.id}/save`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({})
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to save service (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = (await readJsonSafely(response)) as { fileName?: unknown; warningCount?: unknown } | null;
      const savedFileName = typeof payload?.fileName === "string" ? payload.fileName : null;
      const warningCount = typeof payload?.warningCount === "number" ? payload.warningCount : 0;

      saveConfirmationMessage = savedFileName
        ? `Saved ${currentService.name} to ${savedFileName}${warningCount > 0 ? ` (${warningCount} warning${warningCount === 1 ? "" : "s"})` : ""}.`
        : `Saved ${currentService.name}.`;

      await refreshSavedServices();
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not save this service.";
    } finally {
      serviceSaving = false;
    }
  };

  const openLoadDialog = async () => {
    loadDialogOpen = true;
    serviceMessage = null;
    loadConfirmationMessage = null;

    try {
      const files = await refreshSavedServices();

      if (files.length === 0) {
        loadPreview = null;
        selectedSavedFileName = null;
        return;
      }

      const defaultFileName =
        selectedSavedFileName && files.some((file) => file.fileName === selectedSavedFileName)
          ? selectedSavedFileName
          : files[0]?.fileName ?? null;

      selectedSavedFileName = defaultFileName;

      if (!defaultFileName) {
        loadPreview = null;
        return;
      }

      const preview = await previewSavedService(defaultFileName);
      loadPreview = preview;

      if (preview) {
        registerPreviewTitles(preview);
      }
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not load saved services.";
      loadPreview = null;
    }
  };

  const closeLoadDialog = () => {
    if (serviceLoading) {
      return;
    }

    loadDialogOpen = false;
    selectedSavedFileName = null;
    loadPreview = null;
  };

  const handleSavedFileSelection = async (fileName: string) => {
    selectedSavedFileName = fileName;
    loadConfirmationMessage = null;

    try {
      const preview = await previewSavedService(fileName);
      loadPreview = preview;

      if (preview) {
        registerPreviewTitles(preview);
      }
    } catch (error) {
      loadPreview = null;
      serviceMessage = error instanceof Error ? error.message : "Could not preview this saved service.";
    }
  };

  const confirmLoadService = async () => {
    if (serviceLoading) {
      return;
    }

    if (!selectedSavedFileName) {
      serviceMessage = "Choose a saved service to load.";
      return;
    }

    serviceLoading = true;
    serviceMessage = null;

    try {
      const response = await fetchFn(`${servicesEndpoint}/load`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          fileName: selectedSavedFileName
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to load service (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = (await readJsonSafely(response)) as { preview?: unknown; service?: unknown } | null;
      const preview = parsePersistedServicePreview(payload?.preview);
      const serviceSummary = parseServiceSummary(payload?.service ?? null);

      if (!preview || !serviceSummary) {
        throw new Error("Saved service response was malformed.");
      }

      registerPreviewTitles(preview);
      await loadService(serviceSummary.id);

      loadConfirmationMessage = `Loaded ${serviceSummary.name}${preview.warningCount > 0 ? ` with ${preview.warningCount} warning${preview.warningCount === 1 ? "" : "s"}` : ""}.`;
      loadDialogOpen = false;
      selectedSavedFileName = null;
      loadPreview = null;
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not load the selected service.";
    } finally {
      serviceLoading = false;
    }
  };

  const handleGlobalKeydown = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      void saveCurrentService();
    }
  };

  const ensureService = async (): Promise<ServiceSummary | null> => {
    if (currentService) {
      return currentService;
    }

    const created = await createService();

    if (currentService) {
      return currentService;
    }

    return created;
  };

  const addItemToService = async (input: AddToServiceInput) => {
    if (isTempLibraryId(input.contentId)) {
      serviceMessage = "Please wait for upload to finish before adding this item to the service.";
      return;
    }

    const ensuredService = await ensureService();

    if (!ensuredService) {
      serviceMessage = "Create a service first to add items.";
      return;
    }

    setAddingContentId(input.contentId);
    registerContentTitle({
      pluginType: input.pluginType,
      contentId: input.contentId,
      title: input.title
    });
    serviceMessage = null;

    try {
      const response = await fetchFn(`${servicesEndpoint}/${ensuredService.id}/items`, {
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
        const errorMessage = await parseErrorMessage(response, `Failed to add service item (${response.status})`);
        throw new Error(errorMessage);
      }

      await loadService(ensuredService.id);
      serviceMessage = `Added ${input.title} to service.`;
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not add this item to the service.";
    } finally {
      setAddingContentId(null);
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
      const response = await fetchFn(`${servicesEndpoint}/${currentService.id}/items/reorder`, {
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
        const errorMessage = await parseErrorMessage(response, `Failed to reorder items (${response.status})`);
        throw new Error(errorMessage);
      }

      await loadService(currentService.id);
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not reorder service items.";
    }
  };

  const updateServiceItemTheme = async (itemId: string, themeId: string | null) => {
    if (!currentService) {
      return;
    }

    themeUpdatingItemId = itemId;

    try {
      const response = await fetchFn(`${servicesEndpoint}/${currentService.id}/items/${itemId}/theme`, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          themeId
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to update theme (${response.status})`);
        throw new Error(errorMessage);
      }

      await loadService(currentService.id);
      serviceMessage = "Updated theme assignment.";
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not update theme assignment.";
    } finally {
      themeUpdatingItemId = null;
    }
  };

  const createServiceItemsSnapshot = (): ServiceItemsSnapshot => ({
    items: serviceItems.map((item) => ({ ...item })),
    selectedItemId: selectedServiceItemId
  });

  const applyServiceItemsSnapshot = (snapshot: ServiceItemsSnapshot) => {
    serviceItems = snapshot.items;

    if (snapshot.selectedItemId && snapshot.items.some((item) => item.id === snapshot.selectedItemId)) {
      selectedServiceItemId = snapshot.selectedItemId;
      return;
    }

    selectedServiceItemId = snapshot.items[0]?.id ?? null;
  };

  const removeServiceItem = (itemId: string) => {
    if (removingServiceItemId) {
      return;
    }

    const item = serviceItems.find((candidate) => candidate.id === itemId);

    if (!item) {
      return;
    }

    openConfirmation({
      type: "remove-service-item",
      itemId,
      title: item.title
    });
  };

  const confirmRemoveServiceItem = async (itemId: string, title: string) => {
    const activeServiceId = currentService?.id;

    if (!activeServiceId) {
      return;
    }

    removingServiceItemId = itemId;
    const previousSnapshot = createServiceItemsSnapshot();

    serviceItems = previousSnapshot.items.filter((item) => item.id !== itemId);

    if (selectedServiceItemId === itemId) {
      selectedServiceItemId = serviceItems[0]?.id ?? null;
    }

    try {
      const response = await fetchFn(`${servicesEndpoint}/${activeServiceId}/items/${itemId}`, {
        method: "DELETE",
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to remove service item (${response.status})`);
        throw new Error(errorMessage);
      }

      await loadService(activeServiceId);
      serviceMessage = `Removed ${title}.`;
    } catch (error) {
      applyServiceItemsSnapshot(previousSnapshot);
      serviceMessage = error instanceof Error ? error.message : "Could not remove this service item.";
    } finally {
      removingServiceItemId = null;
    }
  };

  const handleSelectServiceItem = (itemId: string, jumpToLiveItem?: (itemId: string) => void, isLive?: boolean) => {
    selectedServiceItemId = itemId;

    if (isLive && jumpToLiveItem) {
      jumpToLiveItem(itemId);
    }
  };

  return {
    get currentService() {
      return currentService;
    },
    get serviceItems() {
      return serviceItems;
    },
    get selectedServiceItemId() {
      return selectedServiceItemId;
    },
    get isCreatingService() {
      return isCreatingService;
    },
    get removingServiceItemId() {
      return removingServiceItemId;
    },
    get serviceSaving() {
      return serviceSaving;
    },
    get serviceLoading() {
      return serviceLoading;
    },
    get savedServicesLoading() {
      return savedServicesLoading;
    },
    get savedServices() {
      return savedServices;
    },
    get selectedSavedFileName() {
      return selectedSavedFileName;
    },
    get loadPreview() {
      return loadPreview;
    },
    get loadDialogOpen() {
      return loadDialogOpen;
    },
    get saveConfirmationMessage() {
      return saveConfirmationMessage;
    },
    get loadConfirmationMessage() {
      return loadConfirmationMessage;
    },
    get serviceMessage() {
      return serviceMessage;
    },
    set serviceMessage(value: string | null) {
      serviceMessage = value;
    },
    get themeUpdatingItemId() {
      return themeUpdatingItemId;
    },
    loadService,
    createService,
    addItemToService,
    moveServiceItem,
    removeServiceItem,
    confirmRemoveServiceItem,
    updateServiceItemTheme,
    saveCurrentService,
    openLoadDialog,
    closeLoadDialog,
    handleSavedFileSelection,
    confirmLoadService,
    handleGlobalKeydown,
    handleSelectServiceItem,
    refreshSavedServices,
    formatSavedAt
  };
};
