import { createConfirmationState, type ConfirmationState } from "$lib/state/confirmation.svelte";
import { createEditorsState, type EditorsState } from "$lib/state/editors.svelte";
import { createLibraryState, type LibraryState } from "$lib/state/library.svelte";
import { createControlWebsocketState, type ControlWebsocketState } from "$lib/state/websocket.svelte";
import { createScreensState, type ScreensState } from "$lib/state/screens.svelte";
import { createThemesState, type ThemesState } from "$lib/state/themes.svelte";
import { createServiceState, type ServiceState } from "$lib/state/service.svelte";
import { createLiveEngineState, type LiveEngineState } from "$lib/state/live-engine.svelte";
import { createOnboardingState, type OnboardingState } from "$lib/state/onboarding.svelte";
import type { ControlLiveState } from "$lib/types/live";

export interface PageOrchestrator {
  screensState: ScreensState;
  libraryState: LibraryState;
  editorsState: EditorsState;
  websocketState: ControlWebsocketState;
  liveEngineState: LiveEngineState;
  serviceState: ServiceState;
  themesState: ThemesState;
  confirmationState: ConfirmationState;
  onboardingState: OnboardingState;
  handleDeleteTheme: (themeId: string) => void;
  handleSelectServiceItem: (itemId: string) => void;
  handleGoLive: () => void;
  handlePrevious: () => void;
  handleNext: () => void;
  handleBlank: () => void;
  handleMediaPlay: () => void;
  handleMediaPause: () => void;
  handleMediaStop: () => void;
}

/**
 * Creates all domain state modules, wires cross-domain dependencies, sets up
 * lifecycle effects, and returns the assembled orchestrator.
 *
 * Must be called synchronously from a Svelte component's `<script>` block so
 * the `$effect` calls bind to the correct component lifecycle.
 */
export const createPageOrchestrator = (): PageOrchestrator => {
  // Forward-declared so modules can reference each other during wiring.
  let serviceState: ServiceState;

  const screensState = createScreensState({
    setMessage: (message) => {
      serviceState.serviceMessage = message;
    }
  });

  const libraryState = createLibraryState({
    setMessage: (message) => {
      serviceState.serviceMessage = message;
    }
  });

  const editorsState = createEditorsState({
    setMessage: (message) => {
      serviceState.serviceMessage = message;
    },
    loadCustomSlidesLibrary: () => libraryState.loadCustomSlidesLibrary(),
    loadSongsLibrary: (options) => libraryState.loadSongsLibrary(options)
  });

  const websocketState = createControlWebsocketState({
    onScreensChanged: () => {
      void screensState.loadScreens();
    }
  });

  const liveEngineState = createLiveEngineState({
    setMessage: (message) => {
      serviceState.serviceMessage = message;
    },
    getLiveState: () => websocketState.liveState,
    setLiveState: (state: ControlLiveState) => {
      websocketState.liveState = state;
    }
  });

  serviceState = createServiceState({
    setMessage: (message) => {
      serviceState.serviceMessage = message;
    },
    getContentTitleById: () => libraryState.contentTitleById,
    setAddingContentId: (value) => libraryState.setAddingContentId(value),
    registerContentTitle: (input) => libraryState.registerContentTitle(input),
    registerPreviewTitles: (preview) => libraryState.registerPreviewTitles(preview),
    openConfirmation: (action) => confirmationState.open(action)
  });

  const themesState = createThemesState({
    setMessage: (message) => {
      serviceState.serviceMessage = message;
    },
    onThemesChanged: async () => {
      if (serviceState.currentService) {
        await serviceState.loadService(serviceState.currentService.id);
      }
    }
  });

  const confirmationState = createConfirmationState({
    onRemoveServiceItem: (itemId, title) => serviceState.confirmRemoveServiceItem(itemId, title),
    onDeleteCustomSlides: libraryState.deleteCustomSlidesSet,
    onDeleteSong: libraryState.deleteSong,
    onDeleteImage: libraryState.deleteImage,
    onDeleteMedia: libraryState.deleteMedia,
    onDeleteTheme: (themeId, title) => themesState.confirmDeleteTheme(themeId, title)
  });

  // --- Cross-domain action handlers ---

  const handleDeleteTheme = (themeId: string) => {
    themesState.deleteTheme(themeId, (id, label) => {
      confirmationState.open({
        type: "delete-theme",
        themeId: id,
        title: label
      });
    });
  };

  const handleSelectServiceItem = (itemId: string) => {
    serviceState.handleSelectServiceItem(
      itemId,
      (id) => void liveEngineState.jumpToLiveItem(id, serviceState.currentService),
      websocketState.liveState.state === "live"
    );
  };

  const handleGoLive = () => {
    liveEngineState.handleGoLive(serviceState.currentService, serviceState.serviceItems, serviceState.selectedServiceItemId);
  };

  const handlePrevious = () => {
    liveEngineState.handlePrevious(websocketState.liveState);
  };

  const handleNext = () => {
    liveEngineState.handleNext(websocketState.liveState);
  };

  const handleBlank = () => {
    liveEngineState.handleBlank(websocketState.liveState);
  };

  const handleMediaPlay = () => {
    liveEngineState.handleMediaPlay(websocketState.liveState);
  };

  const handleMediaPause = () => {
    liveEngineState.handleMediaPause(websocketState.liveState);
  };

  const handleMediaStop = () => {
    liveEngineState.handleMediaStop(websocketState.liveState);
  };

  // --- Onboarding (depends on cross-domain handlers above) ---

  const onboardingState = createOnboardingState({
    getCurrentService: () => serviceState.currentService,
    getLiveState: () => websocketState.liveState,
    getCurrentLiveServiceId: () => websocketState.currentServiceId,
    getScreens: () => screensState.screens,
    getIsLive: () => websocketState.isLive,
    getHasHydratedState: () => screensState.hasLoadedScreens && websocketState.hasReceivedLiveState,
    onCreateService: () => serviceState.createService(),
    onGoLive: () => handleGoLive()
  });

  // --- Lifecycle effects (bound to the calling component) ---

  $effect(() => {
    if (editorsState.anyOpen || themesState.themeManagerOpen || confirmationState.isOpen || serviceState.loadDialogOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
    };
  });

  $effect(() => {
    void Promise.all([libraryState.loadPlugins(), themesState.loadThemes(), screensState.loadViewTemplates(), screensState.loadScreens()]);
    window.addEventListener("keydown", serviceState.handleGlobalKeydown);
    websocketState.start();

    return () => {
      window.removeEventListener("keydown", serviceState.handleGlobalKeydown);
      websocketState.stop();
    };
  });

  return {
    screensState,
    libraryState,
    editorsState,
    websocketState,
    liveEngineState,
    serviceState,
    themesState,
    confirmationState,
    onboardingState,
    handleDeleteTheme,
    handleSelectServiceItem,
    handleGoLive,
    handlePrevious,
    handleNext,
    handleBlank,
    handleMediaPlay,
    handleMediaPause,
    handleMediaStop
  };
};
