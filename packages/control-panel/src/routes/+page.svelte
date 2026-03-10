<script lang="ts">
  import { TransitionType } from "@worship-presenter/core";
  import TopNav from "$lib/components/TopNav.svelte";
  import LibraryDomain from "$lib/components/library/LibraryDomain.svelte";
  import ServiceColumn from "$lib/components/service/ServiceColumn.svelte";
  import ServiceLoadDialog from "$lib/components/service/ServiceLoadDialog.svelte";
  import ScreenManagementPanel from "$lib/components/screens/ScreenManagementPanel.svelte";
  import PreviewPane from "$lib/components/live/PreviewPane.svelte";
  import LiveControls from "$lib/components/live/LiveControls.svelte";
  import EditorDialogHost from "$lib/components/editors/EditorDialogHost.svelte";
  import ConfirmationDialog from "$lib/components/shared/ConfirmationDialog.svelte";
  import OnboardingChecklist from "$lib/components/shared/OnboardingChecklist.svelte";
  import ThemeManagerDialog from "$lib/components/themes/ThemeManagerDialog.svelte";
  import { mediaPluginId } from "$lib/utils/constants";
  import { createPageOrchestrator } from "$lib/state/page-orchestrator.svelte";

  const {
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
  } = createPageOrchestrator();
</script>

<svelte:head>
  <title>Worship Presenter Control Panel</title>
</svelte:head>

<div class="shell">
  <TopNav connectionStatus={websocketState.connectionStatus} onOpenSettings={themesState.openThemeManager} />

  {#if serviceState.loadDialogOpen}
    <ServiceLoadDialog state={serviceState} />
  {/if}

  <ConfirmationDialog state={confirmationState} />

  {#if themesState.themeManagerOpen}
    <ThemeManagerDialog state={themesState} onDeleteTheme={handleDeleteTheme} />
  {/if}

  <EditorDialogHost state={editorsState} />

  <div class="onboarding-slot">
    <OnboardingChecklist
      onboarding={onboardingState}
      onCreateService={() => serviceState.createService()}
      onGoLive={handleGoLive}
    />
  </div>

  <main class="layout">
    <LibraryDomain
      {libraryState}
      {editorsState}
      {confirmationState}
      onAddToService={serviceState.addItemToService}
    />

    <ServiceColumn
      {serviceState}
      themes={themesState.themes}
      liveState={websocketState.liveState}
      onSelectItem={handleSelectServiceItem}
    />

    <PreviewPane liveState={websocketState.liveState} />

    <ScreenManagementPanel
      screens={screensState.screens}
      templates={screensState.viewTemplates}
      updatingTemplateScreenId={screensState.updatingScreenTemplateId}
      renamingScreenId={screensState.renamingScreenId}
      onTemplateChange={screensState.updateScreenTemplate}
      onRename={screensState.renameScreen}
    />

    <LiveControls
      hasServiceItems={serviceState.serviceItems.length > 0}
      isConnected={websocketState.isConnected}
      isBlanked={websocketState.liveState.blanked}
      transitionType={websocketState.liveState.transitionType ?? TransitionType.Fade}
      mediaIsLive={websocketState.liveState.slide?.pluginType === mediaPluginId}
      mediaPlaybackState={websocketState.liveState.mediaPlaybackState?.playbackState ?? "stopped"}
      mediaPlaybackUpdating={liveEngineState.mediaPlaybackUpdating}
      transitionUpdating={liveEngineState.transitionUpdating}
      onTransitionChange={liveEngineState.handleTransitionChange}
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

  :global([aria-label="Service management panel"]) {
    grid-area: service;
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

  .onboarding-slot {
    padding: 0.85rem 0.85rem 0;
  }

  .onboarding-slot:empty {
    display: none;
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
  }
</style>
