<script lang="ts">
  import { TransitionType } from "@worship-presenter/core";
  import TopNav from "$lib/components/TopNav.svelte";
  import LibraryDomain from "$lib/components/library/LibraryDomain.svelte";
  import ServiceBuilder from "$lib/components/ServiceBuilder.svelte";
  import ScreenManagementPanel from "$lib/components/ScreenManagementPanel.svelte";
  import PreviewPane from "$lib/components/PreviewPane.svelte";
  import LiveControls from "$lib/components/LiveControls.svelte";
  import EditorDialogHost from "$lib/components/editors/EditorDialogHost.svelte";
  import ConfirmationDialog from "$lib/components/shared/ConfirmationDialog.svelte";
  import ThemeManager, { type ThemeManagerState } from "$lib/components/ThemeManager.svelte";
  import type { ThemeEditorPayload } from "$lib/components/ThemeEditor.svelte";
  import type {
    AddToServiceInput,
    ControlLiveState,
    PersistedServicePreview,
    SavedServiceSummary,
    ScreenSummary,
    ServiceItemSummary,
    ServiceItemsSnapshot,
    ServiceSummary,
    ServiceWithItems,
    ThemeDetail,
    ThemeSummary,
    ViewTemplateOption
  } from "$lib/types";
  import {
    defaultViewTemplates,
    liveEndpoint,
    mediaPluginId,
    screensEndpoint,
    servicesEndpoint,
    themesEndpoint,
    transitionSettingsEndpoint,
    viewTemplatesEndpoint
  } from "$lib/utils/constants";
  import { parseErrorMessage, readJsonSafely } from "$lib/utils/http";
  import { createConfirmationState } from "$lib/state/confirmation.svelte";
  import { createEditorsState } from "$lib/state/editors.svelte";
  import { createLibraryState } from "$lib/state/library.svelte";
  import { createControlWebsocketState } from "$lib/state/websocket.svelte";
  import { parseIncomingState } from "$lib/utils/live-state";
  import { isTempLibraryId, normalizeMediaId } from "$lib/utils/media";
  import { parseScreenSummary, parseViewTemplateOption, sortScreens } from "$lib/utils/screens";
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
  import { parseThemeDetail, parseThemeSummary } from "$lib/utils/theme";

  let themes = $state<ThemeSummary[]>([]);
  let themeUpdatingItemId = $state<string | null>(null);
  let themeManagerOpen = $state(false);
  let themeManagerLoading = $state(false);
  let themeManagerSaving = $state(false);
  let themeManagerDeletingThemeId = $state<string | null>(null);
  let themeManagerErrorMessage = $state<string | null>(null);
  let themeEditorOpen = $state(false);
  let themeEditorMode = $state<"create" | "edit">("create");
  let editingTheme = $state<ThemeDetail | null>(null);
  let currentService = $state<ServiceSummary | null>(null);
  let serviceItems = $state<ServiceItemSummary[]>([]);
  let selectedServiceItemId = $state<string | null>(null);

  let screens = $state<ScreenSummary[]>([]);
  let viewTemplates = $state<ViewTemplateOption[]>(defaultViewTemplates);
  let updatingScreenTemplateId = $state<string | null>(null);
  let renamingScreenId = $state<string | null>(null);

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
  let transitionUpdating = $state(false);
  let mediaPlaybackUpdating = $state(false);

  const libraryState = createLibraryState({
    setMessage: (message) => {
      serviceMessage = message;
    }
  });

  const editorsState = createEditorsState({
    setMessage: (message) => {
      serviceMessage = message;
    },
    loadCustomSlidesLibrary: () => libraryState.loadCustomSlidesLibrary(),
    loadSongsLibrary: (options) => libraryState.loadSongsLibrary(options)
  });

  const serviceDialogsOpen = $derived.by(() => loadDialogOpen);

  const themeManagerState = $derived.by(
    (): ThemeManagerState => ({
      themes,
      loading: themeManagerLoading,
      deletingThemeId: themeManagerDeletingThemeId,
      saving: themeManagerSaving,
      errorMessage: themeManagerErrorMessage,
      editorOpen: themeEditorOpen,
      editorMode: themeEditorMode,
      editingTheme
    })
  );

  const loadThemes = async (): Promise<boolean> => {
    themeManagerLoading = true;

    try {
      const response = await fetch(themesEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load themes (${response.status})`);
      }

      const payload = (await readJsonSafely(response)) as {
        themes?: unknown[];
      } | null;

      themes = (payload?.themes ?? []).map((theme) => parseThemeSummary(theme)).filter((theme): theme is ThemeSummary => theme !== null);

      if (themeManagerOpen) {
        themeManagerErrorMessage = null;
      }

      return true;
    } catch (error) {
      themes = [];

      if (themeManagerOpen) {
        themeManagerErrorMessage = error instanceof Error ? error.message : "Could not load themes.";
      }

      return false;
    } finally {
      themeManagerLoading = false;
    }
  };

  const loadThemeDetailById = async (themeId: string): Promise<ThemeDetail | null> => {
    try {
      const response = await fetch(`${themesEndpoint}/${themeId}`, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to load theme (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = await readJsonSafely(response);
      const parsed = parseThemeDetail(payload);

      if (!parsed) {
        throw new Error("Theme payload was malformed.");
      }

      return parsed;
    } catch (error) {
      themeManagerErrorMessage = error instanceof Error ? error.message : "Could not load theme details.";
      return null;
    }
  };

  const closeThemeEditor = () => {
    if (themeManagerSaving) {
      return;
    }

    themeEditorOpen = false;
    themeEditorMode = "create";
    editingTheme = null;
  };

  const openThemeManager = () => {
    themeManagerOpen = true;
    themeManagerErrorMessage = null;
    void loadThemes();
  };

  const closeThemeManager = () => {
    if (themeManagerSaving || themeManagerLoading) {
      return;
    }

    themeEditorOpen = false;
    themeEditorMode = "create";
    editingTheme = null;
    themeManagerOpen = false;
    themeManagerErrorMessage = null;
  };

  const openCreateThemeEditor = () => {
    themeEditorMode = "create";
    editingTheme = null;
    themeEditorOpen = true;
    themeManagerErrorMessage = null;
  };

  const openEditThemeEditor = async (themeId: string) => {
    if (themeManagerSaving) {
      return;
    }

    themeManagerErrorMessage = null;
    const detail = await loadThemeDetailById(themeId);

    if (!detail) {
      return;
    }

    editingTheme = detail;
    themeEditorMode = "edit";
    themeEditorOpen = true;
  };

  const saveThemeFromEditor = async (payload: ThemeEditorPayload) => {
    if (themeManagerSaving) {
      return;
    }

    themeManagerSaving = true;
    themeManagerErrorMessage = null;

    try {
      const editingThemeId = themeEditorMode === "edit" ? editingTheme?.id ?? null : null;
      const isEditing = editingThemeId !== null;
      const endpoint = isEditing ? `${themesEndpoint}/${editingThemeId}` : themesEndpoint;
      const method = isEditing ? "PUT" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to save theme (${response.status})`);
        throw new Error(errorMessage);
      }

      closeThemeEditor();
      await loadThemes();

      if (currentService) {
        await loadService(currentService.id);
      }

      serviceMessage = isEditing ? "Theme updated." : "Theme created.";
    } catch (error) {
      themeManagerErrorMessage = error instanceof Error ? error.message : "Could not save theme.";
    } finally {
      themeManagerSaving = false;
    }
  };

  const confirmDeleteTheme = async (themeId: string, label: string) => {
    themeManagerDeletingThemeId = themeId;
    themeManagerErrorMessage = null;

    try {
      const response = await fetch(`${themesEndpoint}/${themeId}`, {
        method: "DELETE",
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to delete theme (${response.status})`);
        throw new Error(errorMessage);
      }

      if (themeEditorOpen && editingTheme?.id === themeId) {
        closeThemeEditor();
      }

      await loadThemes();

      if (currentService) {
        await loadService(currentService.id);
      }

      serviceMessage = `Deleted ${label}.`;
    } catch (error) {
      themeManagerErrorMessage = error instanceof Error ? error.message : "Could not delete theme.";
    } finally {
      themeManagerDeletingThemeId = null;
    }
  };

  const deleteTheme = (themeId: string) => {
    if (themeManagerSaving || themeManagerDeletingThemeId) {
      return;
    }

    const existing = themes.find((theme) => theme.id === themeId);
    const label = existing?.name ?? "this theme";

    confirmationState.open({
      type: "delete-theme",
      themeId,
      title: label
    });
  };

  const fetchLatestServiceSummary = async (): Promise<ServiceSummary | null> => {
    try {
      const latestResponse = await fetch(`${servicesEndpoint}/latest`, {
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

      const listResponse = await fetch(`${servicesEndpoint}?limit=1`, {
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
    const response = await fetch(`${servicesEndpoint}/${serviceId}`, {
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
      .map((item) => mapServiceItem(item, libraryState.contentTitleById));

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
        response = await fetch(servicesEndpoint, {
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
      const response = await fetch(`${servicesEndpoint}/saved`, {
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
    const response = await fetch(`${servicesEndpoint}/load`, {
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
      const response = await fetch(`${servicesEndpoint}/${currentService.id}/save`, {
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
        libraryState.registerPreviewTitles(preview);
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
        libraryState.registerPreviewTitles(preview);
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
      const response = await fetch(`${servicesEndpoint}/load`, {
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

      libraryState.registerPreviewTitles(preview);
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

    libraryState.setAddingContentId(input.contentId);
    libraryState.registerContentTitle({
      pluginType: input.pluginType,
      contentId: input.contentId,
      title: input.title
    });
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
        const errorMessage = await parseErrorMessage(response, `Failed to add service item (${response.status})`);
        throw new Error(errorMessage);
      }

      await loadService(ensuredService.id);
      serviceMessage = `Added ${input.title} to service.`;
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not add this item to the service.";
    } finally {
      if (libraryState.addingContentId === input.contentId) {
        libraryState.setAddingContentId(null);
      }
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
      const response = await fetch(`${servicesEndpoint}/${currentService.id}/items/${itemId}/theme`, {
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

    confirmationState.open({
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
      const response = await fetch(`${servicesEndpoint}/${activeServiceId}/items/${itemId}`, {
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

  const callLiveAction = async (
    path: string,
    payload?: Record<string, unknown>
  ): Promise<ControlLiveState | null> => {
    const response = await fetch(`${liveEndpoint}${path}`, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json"
      },
      body: payload ? JSON.stringify(payload) : undefined
    });

    if (!response.ok) {
      let errorMessage = `Live API request failed (${response.status})`;

      try {
        const errorPayload = (await response.json()) as { error?: string };

        if (typeof errorPayload.error === "string" && errorPayload.error.trim().length > 0) {
          errorMessage = errorPayload.error;
        }
      } catch {
        // Ignore malformed error payloads.
      }

      throw new Error(errorMessage);
    }

    const raw = (await response.json()) as unknown;
    const parsed = parseIncomingState(raw);

    if (parsed) {
      websocketState.liveState = parsed;
    }

    return parsed;
  };

  const goLiveWithItem = async (itemId: string) => {
    if (!currentService) {
      serviceMessage = "Create a service first before going live.";
      return;
    }

    try {
      await callLiveAction("/go", {
        serviceId: currentService.id,
        itemId
      });

      serviceMessage = "Live output updated.";
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not go live.";
    }
  };

  const jumpToLiveItem = async (itemId: string) => {
    if (!currentService) {
      return;
    }

    try {
      await callLiveAction("/goto", {
        serviceId: currentService.id,
        itemId
      });
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not switch live item.";
    }
  };

  const handleSelectServiceItem = (itemId: string) => {
    selectedServiceItemId = itemId;

    if (websocketState.liveState.state === "live") {
      void jumpToLiveItem(itemId);
    }
  };

  const handleGoLive = () => {
    if (!currentService || serviceItems.length === 0) {
      serviceMessage = "Add items to your service before going live.";
      return;
    }

    const targetItemId = selectedServiceItemId ?? serviceItems[0]?.id;

    if (!targetItemId) {
      serviceMessage = "Select a service item before going live.";
      return;
    }

    void goLiveWithItem(targetItemId);
  };

  const handlePrevious = () => {
    if (!websocketState.liveState.isLive && websocketState.liveState.state !== "live") {
      serviceMessage = "Go live before using navigation controls.";
      return;
    }

    void callLiveAction("/prev").catch((error) => {
      serviceMessage = error instanceof Error ? error.message : "Could not move to previous slide.";
    });
  };

  const handleNext = () => {
    if (!websocketState.liveState.isLive && websocketState.liveState.state !== "live") {
      serviceMessage = "Go live before using navigation controls.";
      return;
    }

    void callLiveAction("/next").catch((error) => {
      serviceMessage = error instanceof Error ? error.message : "Could not move to next slide.";
    });
  };

  const handleBlank = () => {
    if (!websocketState.liveState.isLive && websocketState.liveState.state !== "live") {
      serviceMessage = "Go live before toggling blank mode.";
      return;
    }

    void callLiveAction("/blank").catch((error) => {
      serviceMessage = error instanceof Error ? error.message : "Could not toggle blank output.";
    });
  };

  const callMediaPlaybackAction = async (
    action: "play" | "pause" | "stop",
    mediaId: string | null
  ): Promise<void> => {
    mediaPlaybackUpdating = true;

    try {
      const normalizedMediaId = normalizeMediaId(mediaId);

      const response = await fetch(`${liveEndpoint}/media/${action}`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify(normalizedMediaId ? { mediaId: normalizedMediaId } : {})
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to ${action} media (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = (await readJsonSafely(response)) as {
        state?: unknown;
      } | null;

      if (payload?.state) {
        const parsed = parseIncomingState(payload.state);

        if (parsed) {
          websocketState.liveState = parsed;
        }
      }

      const message =
        action === "play"
          ? "Media playback started."
          : action === "pause"
            ? "Media playback paused."
            : "Media playback stopped.";

      serviceMessage = message;
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : `Could not ${action} media playback.`;
    } finally {
      mediaPlaybackUpdating = false;
    }
  };

  const handleMediaPlay = () => {
    if (!websocketState.liveState.isLive && websocketState.liveState.state !== "live") {
      serviceMessage = "Go live with a media item before pressing play.";
      return;
    }

    if (websocketState.liveState.slide?.pluginType !== mediaPluginId) {
      serviceMessage = "Play controls are only available when media is live.";
      return;
    }

    const mediaId =
      normalizeMediaId(
        typeof websocketState.liveState.slide?.contentId === "string" ? websocketState.liveState.slide.contentId : null
      ) ?? normalizeMediaId(websocketState.liveState.mediaPlaybackState?.mediaId ?? null);

    if (!mediaId) {
      serviceMessage = "No media item selected for playback.";
      return;
    }

    void callMediaPlaybackAction("play", mediaId);
  };

  const handleMediaPause = () => {
    if (!websocketState.liveState.isLive && websocketState.liveState.state !== "live") {
      serviceMessage = "Go live with a media item before pressing pause.";
      return;
    }

    if (websocketState.liveState.slide?.pluginType !== mediaPluginId) {
      serviceMessage = "Pause controls are only available when media is live.";
      return;
    }

    const mediaId =
      normalizeMediaId(websocketState.liveState.mediaPlaybackState?.mediaId ?? null) ??
      normalizeMediaId(
        typeof websocketState.liveState.slide?.contentId === "string" ? websocketState.liveState.slide.contentId : null
      );

    if (!mediaId) {
      serviceMessage = "No media item selected for playback.";
      return;
    }

    void callMediaPlaybackAction("pause", mediaId);
  };

  const handleMediaStop = () => {
    if (!websocketState.liveState.isLive && websocketState.liveState.state !== "live") {
      serviceMessage = "Go live with a media item before pressing stop.";
      return;
    }

    if (websocketState.liveState.slide?.pluginType !== mediaPluginId) {
      serviceMessage = "Stop controls are only available when media is live.";
      return;
    }

    void callMediaPlaybackAction("stop", null);
  };

  const handleTransitionChange = async (transitionType: TransitionType) => {
    if (transitionUpdating) {
      return;
    }

    transitionUpdating = true;

    try {
      const response = await fetch(transitionSettingsEndpoint, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({ transitionType })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to update transition (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = (await readJsonSafely(response)) as {
        transitionType?: unknown;
        transitionDurationMs?: unknown;
      } | null;

      if (
        payload?.transitionType === TransitionType.Cut ||
        payload?.transitionType === TransitionType.Fade ||
        payload?.transitionType === TransitionType.SlideLeft ||
        payload?.transitionType === TransitionType.SlideRight
      ) {
        websocketState.liveState = {
          ...websocketState.liveState,
          transitionType: payload.transitionType,
          transitionDurationMs:
            typeof payload.transitionDurationMs === "number" && Number.isInteger(payload.transitionDurationMs)
              ? payload.transitionDurationMs
              : websocketState.liveState.transitionDurationMs
        };
      }

      serviceMessage = `Transition set to ${transitionType}.`;
    } catch (error) {
      serviceMessage = error instanceof Error ? error.message : "Could not update transition.";
    } finally {
      transitionUpdating = false;
    }
  };

  const confirmationState = createConfirmationState({
    onRemoveServiceItem: confirmRemoveServiceItem,
    onDeleteCustomSlides: libraryState.deleteCustomSlidesSet,
    onDeleteSong: libraryState.deleteSong,
    onDeleteImage: libraryState.deleteImage,
    onDeleteMedia: libraryState.deleteMedia,
    onDeleteTheme: confirmDeleteTheme
  });

  const loadViewTemplates = async (): Promise<void> => {
    try {
      const response = await fetch(viewTemplatesEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        viewTemplates = defaultViewTemplates;
        return;
      }

      const payload = (await readJsonSafely(response)) as { templates?: unknown[] } | null;
      const parsed = Array.isArray(payload?.templates)
        ? payload.templates
            .map((entry) => parseViewTemplateOption(entry))
            .filter((entry): entry is ViewTemplateOption => entry !== null)
        : [];

      viewTemplates = parsed.length > 0 ? parsed : defaultViewTemplates;
    } catch {
      viewTemplates = defaultViewTemplates;
    }
  };

  const loadScreens = async (options: { surfaceErrors?: boolean } = {}): Promise<boolean> => {
    const { surfaceErrors = false } = options;

    try {
      const response = await fetch(screensEndpoint, {
        headers: {
          accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to load screens (${response.status})`);
      }

      const payload = (await readJsonSafely(response)) as { screens?: unknown[] } | null;
      const parsedScreens = Array.isArray(payload?.screens)
        ? payload.screens.map((entry) => parseScreenSummary(entry)).filter((entry): entry is ScreenSummary => entry !== null)
        : [];

      screens = sortScreens(parsedScreens);
      return true;
    } catch (error) {
      if (surfaceErrors) {
        serviceMessage = error instanceof Error ? error.message : "Could not load screens.";
      }

      return false;
    }
  };

  const websocketState = createControlWebsocketState({
    onScreensChanged: () => {
      void loadScreens();
    }
  });

  const isConnected = $derived.by(() => websocketState.isConnected);

  const updateScreenTemplate = async (screenId: string, templateId: string) => {
    if (updatingScreenTemplateId) {
      return;
    }

    const previousScreens = screens;
    updatingScreenTemplateId = screenId;

    screens = sortScreens(
      screens.map((screen) =>
        screen.screenId === screenId
          ? {
              ...screen,
              assignedTemplate: templateId
            }
          : screen
      )
    );

    try {
      const response = await fetch(`${screensEndpoint}/${encodeURIComponent(screenId)}/template`, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          assignedTemplate: templateId
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to update screen template (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = parseScreenSummary(await readJsonSafely(response));

      if (payload) {
        screens = sortScreens(screens.map((screen) => (screen.screenId === payload.screenId ? payload : screen)));
      }

      serviceMessage = "Screen template updated.";
    } catch (error) {
      screens = previousScreens;
      serviceMessage = error instanceof Error ? error.message : "Could not update screen template.";
    } finally {
      updatingScreenTemplateId = null;
    }
  };

  const renameScreen = async (screenId: string, nextName: string) => {
    if (renamingScreenId) {
      return;
    }

    const previousScreens = screens;
    renamingScreenId = screenId;

    screens = sortScreens(
      screens.map((screen) =>
        screen.screenId === screenId
          ? {
              ...screen,
              screenName: nextName
            }
          : screen
      )
    );

    try {
      const response = await fetch(`${screensEndpoint}/${encodeURIComponent(screenId)}/name`, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({
          screenName: nextName
        })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to rename screen (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = parseScreenSummary(await readJsonSafely(response));

      if (payload) {
        screens = sortScreens(screens.map((screen) => (screen.screenId === payload.screenId ? payload : screen)));
      }

      serviceMessage = "Screen renamed.";
    } catch (error) {
      screens = previousScreens;
      serviceMessage = error instanceof Error ? error.message : "Could not rename screen.";
    } finally {
      renamingScreenId = null;
    }
  };

  $effect(() => {
    if (editorsState.anyOpen || themeManagerOpen || confirmationState.isOpen || serviceDialogsOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
    };
  });

  $effect(() => {
    void Promise.all([libraryState.loadPlugins(), loadThemes(), loadViewTemplates(), loadScreens()]);
    window.addEventListener("keydown", handleGlobalKeydown);
    websocketState.start();

    return () => {
      window.removeEventListener("keydown", handleGlobalKeydown);
      websocketState.stop();
    };
  });
</script>

<svelte:head>
  <title>Worship Presenter Control Panel</title>
</svelte:head>

<div class="shell">
  <TopNav connectionStatus={websocketState.connectionStatus} onOpenSettings={openThemeManager} />

  {#if loadDialogOpen}
    <div
      class="service-load-overlay"
      role="presentation"
      tabindex="-1"
      onkeydown={(event) => {
        if (event.key === "Escape") {
          closeLoadDialog();
        }
      }}
      onclick={(event) => {
        if (event.currentTarget === event.target) {
          closeLoadDialog();
        }
      }}
    >
      <div class="service-load-dialog" role="dialog" aria-modal="true" aria-label="Load saved service">
        <header>
          <h2>Load Saved Service</h2>
          <button type="button" class="close" onclick={closeLoadDialog} disabled={serviceLoading}>Close</button>
        </header>

        {#if savedServices.length === 0}
          <p class="empty">No saved services found.</p>
        {:else}
          <div class="load-layout">
            <div class="saved-files" role="listbox" aria-label="Saved service files">
              {#each savedServices as saved (saved.fileName)}
                <button
                  type="button"
                  class:selected={selectedSavedFileName === saved.fileName}
                  onclick={() => void handleSavedFileSelection(saved.fileName)}
                >
                  <strong>{saved.serviceName}</strong>
                  <span>{saved.fileName}</span>
                  <small>{saved.itemCount} items • {formatSavedAt(saved.savedAt)}</small>
                </button>
              {/each}
            </div>

            <div class="preview">
              {#if loadPreview}
                <h3>Preview: {loadPreview.serviceName}</h3>
                <p>{loadPreview.itemCount} items • {loadPreview.warningCount} warnings</p>
                <ol>
                  {#each loadPreview.items as item (item.order + ':' + item.pluginType + ':' + item.contentId)}
                    <li>
                      <div>
                        <strong>{item.title}</strong>
                        <small>{item.pluginType} • {item.contentId}</small>
                        {#if item.themeId}
                          <small>Theme {item.themeId}</small>
                        {/if}
                        {#if item.hasWarning}
                          <small class="warning">Warning: {item.warnings.join(", ")}</small>
                        {/if}
                      </div>
                    </li>
                  {/each}
                </ol>
              {:else}
                <p class="empty">Choose a saved service to preview.</p>
              {/if}
            </div>
          </div>
        {/if}

        <footer>
          <button type="button" class="secondary" onclick={() => void refreshSavedServices()} disabled={savedServicesLoading || serviceLoading}>
            Refresh List
          </button>
          <button type="button" onclick={() => void confirmLoadService()} disabled={!selectedSavedFileName || serviceLoading}>
            {serviceLoading ? "Loading..." : "Load Service"}
          </button>
        </footer>
      </div>
    </div>
  {/if}

  <ConfirmationDialog state={confirmationState} />

  {#if themeManagerOpen}
    <div
      class="theme-manager-overlay"
      role="presentation"
      tabindex="-1"
      onkeydown={(event) => {
        if (event.key === "Escape") {
          closeThemeManager();
        }
      }}
      onclick={(event) => {
        if (event.currentTarget === event.target) {
          closeThemeManager();
        }
      }}
    >
      <div class="theme-manager-dialog" role="dialog" aria-modal="true" aria-label="Theme manager dialog">
        <ThemeManager
          state={themeManagerState}
          onClose={closeThemeManager}
          onRefresh={() => {
            void loadThemes();
          }}
          onOpenCreate={openCreateThemeEditor}
          onOpenEdit={openEditThemeEditor}
          onDelete={deleteTheme}
          onCloseEditor={closeThemeEditor}
          onSaveTheme={saveThemeFromEditor}
        />
      </div>
    </div>
  {/if}

  <EditorDialogHost state={editorsState} />

  <main class="layout">
    <LibraryDomain
      {libraryState}
      {editorsState}
      {confirmationState}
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
        <div class="service-toolbar-actions">
          <button type="button" class="secondary" disabled={!currentService || serviceSaving} onclick={() => void saveCurrentService()}>
            {serviceSaving ? "Saving..." : "Save"}
          </button>
          <button type="button" class="secondary" disabled={serviceLoading || savedServicesLoading} onclick={() => void openLoadDialog()}>
            {serviceLoading || savedServicesLoading ? "Loading..." : "Load"}
          </button>
          <button type="button" disabled={isCreatingService} onclick={createService}>
            {isCreatingService ? "Creating..." : "Create Service"}
          </button>
        </div>
      </div>

      {#if saveConfirmationMessage}
        <p class="service-message success">{saveConfirmationMessage}</p>
      {/if}

      {#if loadConfirmationMessage}
        <p class="service-message success">{loadConfirmationMessage}</p>
      {/if}

      {#if serviceMessage}
        <p class="service-message">{serviceMessage}</p>
      {/if}

      <ServiceBuilder
        items={serviceItems}
        selectedItemId={selectedServiceItemId}
        liveItemId={websocketState.liveState.currentItemId ?? null}
        {themes}
        {themeUpdatingItemId}
        removingItemId={removingServiceItemId}
        onSelectItem={handleSelectServiceItem}
        onMoveItem={moveServiceItem}
        onRemoveItem={removeServiceItem}
        onThemeChange={updateServiceItemTheme}
      />
    </section>

    <PreviewPane liveState={websocketState.liveState} />

    <ScreenManagementPanel
      {screens}
      templates={viewTemplates}
      updatingTemplateScreenId={updatingScreenTemplateId}
      {renamingScreenId}
      onTemplateChange={updateScreenTemplate}
      onRename={renameScreen}
    />

    <LiveControls
      hasServiceItems={serviceItems.length > 0}
      isConnected={isConnected}
      isBlanked={websocketState.liveState.blanked}
      transitionType={websocketState.liveState.transitionType ?? TransitionType.Fade}
      mediaIsLive={websocketState.liveState.slide?.pluginType === mediaPluginId}
      mediaPlaybackState={websocketState.liveState.mediaPlaybackState?.playbackState ?? "stopped"}
      mediaPlaybackUpdating={mediaPlaybackUpdating}
      {transitionUpdating}
      onTransitionChange={handleTransitionChange}
      onGoLive={handleGoLive}
      onPrevious={handlePrevious}
      onNext={handleNext}
      onBlank={handleBlank}
      onMediaPlay={handleMediaPlay}
      onMediaPause={handleMediaPause}
      onMediaStop={handleMediaStop}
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

  .theme-manager-overlay,
  .service-load-overlay {
    position: fixed;
    inset: 0;
    background: rgba(2, 6, 23, 0.75);
    display: grid;
    place-items: center;
    padding: 1rem;
  }

  .theme-manager-overlay {
    z-index: 30;
  }

  .theme-manager-dialog {
    width: min(980px, 100%);
    max-height: 92vh;
    overflow: auto;
  }

  .service-load-overlay {
    z-index: 35;
  }

  .service-load-dialog {
    width: min(1000px, 100%);
    max-height: 90vh;
    overflow: auto;
    border: 1px solid #334155;
    border-radius: 0.75rem;
    background: #0f172a;
    box-shadow: 0 24px 48px rgba(2, 6, 23, 0.45);
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .service-load-dialog header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .service-load-dialog header h2 {
    margin: 0;
    color: #f8fafc;
    font-size: 1rem;
  }

  .service-load-dialog .close,
  .service-load-dialog footer button {
    border: 1px solid #334155;
    border-radius: 0.45rem;
    background: #1e293b;
    color: #e2e8f0;
    font: inherit;
    font-size: 0.8rem;
    font-weight: 600;
    padding: 0.35rem 0.65rem;
    cursor: pointer;
  }

  .service-load-dialog footer button.secondary {
    background: #0f172a;
  }

  .service-load-dialog footer button:disabled,
  .service-load-dialog .close:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .service-load-dialog .load-layout {
    display: grid;
    grid-template-columns: minmax(250px, 320px) minmax(0, 1fr);
    gap: 0.75rem;
    min-height: 320px;
  }

  .service-load-dialog .saved-files {
    border: 1px solid #334155;
    border-radius: 0.6rem;
    background: #0b1220;
    padding: 0.45rem;
    display: grid;
    gap: 0.45rem;
    overflow: auto;
  }

  .service-load-dialog .saved-files button {
    text-align: left;
    border: 1px solid #334155;
    border-radius: 0.5rem;
    background: #111827;
    color: #e2e8f0;
    padding: 0.45rem 0.5rem;
    cursor: pointer;
    display: grid;
    gap: 0.15rem;
  }

  .service-load-dialog .saved-files button.selected {
    border-color: #38bdf8;
    box-shadow: 0 0 0 1px #0ea5e9 inset;
  }

  .service-load-dialog .saved-files button span,
  .service-load-dialog .saved-files button small {
    color: #94a3b8;
    font-size: 0.76rem;
  }

  .service-load-dialog .preview {
    border: 1px solid #334155;
    border-radius: 0.6rem;
    background: #0b1220;
    padding: 0.6rem;
    overflow: auto;
  }

  .service-load-dialog .preview h3 {
    margin: 0;
    font-size: 0.9rem;
    color: #f8fafc;
  }

  .service-load-dialog .preview p {
    margin: 0.35rem 0 0.6rem;
    color: #94a3b8;
    font-size: 0.8rem;
  }

  .service-load-dialog .preview ol {
    margin: 0;
    padding-left: 1rem;
    display: grid;
    gap: 0.5rem;
  }

  .service-load-dialog .preview li {
    color: #e2e8f0;
    font-size: 0.82rem;
  }

  .service-load-dialog .preview li div {
    display: grid;
    gap: 0.1rem;
  }

  .service-load-dialog .preview li small {
    color: #94a3b8;
    font-size: 0.72rem;
  }

  .service-load-dialog .preview li small.warning {
    color: #fca5a5;
  }

  .service-load-dialog .empty {
    color: #94a3b8;
    font-size: 0.85rem;
    margin: 0;
  }

  .service-load-dialog footer {
    display: flex;
    justify-content: flex-end;
    gap: 0.45rem;
  }

  .layout {
    flex: 1;
    display: grid;
    grid-template-columns: 1.15fr 1fr 1fr;
    grid-template-rows: minmax(0, 1fr) auto;
    grid-template-areas:
      "library service preview"
      "screens screens screens"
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

  .service-toolbar-actions {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .service-toolbar button.secondary {
    border-color: #334155;
    background: #1e293b;
    color: #e2e8f0;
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

  .service-message.success {
    border-color: #14532d;
    background: #052e16;
    color: #dcfce7;
  }

  :global([aria-label="Service builder panel"]) {
    flex: 1;
    min-height: 0;
  }

  :global([aria-label="Preview pane"]) {
    grid-area: preview;
  }

  :global([aria-label="Screen management panel"]) {
    grid-area: screens;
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
        "screens screens"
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
        "screens"
        "controls";
    }

    .service-toolbar {
      flex-direction: column;
      align-items: stretch;
    }
  }
</style>
