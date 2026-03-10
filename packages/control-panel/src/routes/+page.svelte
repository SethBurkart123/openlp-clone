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
  import ThemeManager from "$lib/components/ThemeManager.svelte";
  import { mediaPluginId } from "$lib/utils/constants";
  import { createConfirmationState } from "$lib/state/confirmation.svelte";
  import { createEditorsState } from "$lib/state/editors.svelte";
  import { createLibraryState } from "$lib/state/library.svelte";
  import { createControlWebsocketState } from "$lib/state/websocket.svelte";
  import { createScreensState } from "$lib/state/screens.svelte";
  import { createThemesState } from "$lib/state/themes.svelte";
  import { createServiceState } from "$lib/state/service.svelte";
  import { createLiveEngineState } from "$lib/state/live-engine.svelte";
  import { formatSavedAt } from "$lib/utils/service";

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
    setLiveState: (state) => {
      websocketState.liveState = state;
    }
  });

  const serviceState = createServiceState({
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

  const serviceDialogsOpen = $derived.by(() => serviceState.loadDialogOpen);
  const isConnected = $derived.by(() => websocketState.isConnected);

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

  $effect(() => {
    if (editorsState.anyOpen || themesState.themeManagerOpen || confirmationState.isOpen || serviceDialogsOpen) {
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
</script>

<svelte:head>
  <title>Worship Presenter Control Panel</title>
</svelte:head>

<div class="shell">
  <TopNav connectionStatus={websocketState.connectionStatus} onOpenSettings={themesState.openThemeManager} />

  {#if serviceState.loadDialogOpen}
    <div
      class="service-load-overlay"
      role="presentation"
      tabindex="-1"
      onkeydown={(event) => {
        if (event.key === "Escape") {
          serviceState.closeLoadDialog();
        }
      }}
      onclick={(event) => {
        if (event.currentTarget === event.target) {
          serviceState.closeLoadDialog();
        }
      }}
    >
      <div class="service-load-dialog" role="dialog" aria-modal="true" aria-label="Load saved service">
        <header>
          <h2>Load Saved Service</h2>
          <button type="button" class="close" onclick={serviceState.closeLoadDialog} disabled={serviceState.serviceLoading}>Close</button>
        </header>

        {#if serviceState.savedServices.length === 0}
          <p class="empty">No saved services found.</p>
        {:else}
          <div class="load-layout">
            <div class="saved-files" role="listbox" aria-label="Saved service files">
              {#each serviceState.savedServices as saved (saved.fileName)}
                <button
                  type="button"
                  class:selected={serviceState.selectedSavedFileName === saved.fileName}
                  onclick={() => void serviceState.handleSavedFileSelection(saved.fileName)}
                >
                  <strong>{saved.serviceName}</strong>
                  <span>{saved.fileName}</span>
                  <small>{saved.itemCount} items • {formatSavedAt(saved.savedAt)}</small>
                </button>
              {/each}
            </div>

            <div class="preview">
              {#if serviceState.loadPreview}
                <h3>Preview: {serviceState.loadPreview.serviceName}</h3>
                <p>{serviceState.loadPreview.itemCount} items • {serviceState.loadPreview.warningCount} warnings</p>
                <ol>
                  {#each serviceState.loadPreview.items as item (item.order + ':' + item.pluginType + ':' + item.contentId)}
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
          <button type="button" class="secondary" onclick={() => void serviceState.refreshSavedServices()} disabled={serviceState.savedServicesLoading || serviceState.serviceLoading}>
            Refresh List
          </button>
          <button type="button" onclick={() => void serviceState.confirmLoadService()} disabled={!serviceState.selectedSavedFileName || serviceState.serviceLoading}>
            {serviceState.serviceLoading ? "Loading..." : "Load Service"}
          </button>
        </footer>
      </div>
    </div>
  {/if}

  <ConfirmationDialog state={confirmationState} />

  {#if themesState.themeManagerOpen}
    <div
      class="theme-manager-overlay"
      role="presentation"
      tabindex="-1"
      onkeydown={(event) => {
        if (event.key === "Escape") {
          themesState.closeThemeManager();
        }
      }}
      onclick={(event) => {
        if (event.currentTarget === event.target) {
          themesState.closeThemeManager();
        }
      }}
    >
      <div class="theme-manager-dialog" role="dialog" aria-modal="true" aria-label="Theme manager dialog">
        <ThemeManager
          state={themesState.themeManagerState}
          onClose={themesState.closeThemeManager}
          onRefresh={() => {
            void themesState.loadThemes();
          }}
          onOpenCreate={themesState.openCreateThemeEditor}
          onOpenEdit={themesState.openEditThemeEditor}
          onDelete={handleDeleteTheme}
          onCloseEditor={themesState.closeThemeEditor}
          onSaveTheme={themesState.saveThemeFromEditor}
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
      onAddToService={serviceState.addItemToService}
    />

    <section class="service-column" aria-label="Service management panel">
      <div class="service-toolbar">
        <div>
          <h2>Current Service</h2>
          <p>
            {#if serviceState.currentService}
              {serviceState.currentService.name}
            {:else}
              No service created yet.
            {/if}
          </p>
        </div>
        <div class="service-toolbar-actions">
          <button type="button" class="secondary" disabled={!serviceState.currentService || serviceState.serviceSaving} onclick={() => void serviceState.saveCurrentService()}>
            {serviceState.serviceSaving ? "Saving..." : "Save"}
          </button>
          <button type="button" class="secondary" disabled={serviceState.serviceLoading || serviceState.savedServicesLoading} onclick={() => void serviceState.openLoadDialog()}>
            {serviceState.serviceLoading || serviceState.savedServicesLoading ? "Loading..." : "Load"}
          </button>
          <button type="button" disabled={serviceState.isCreatingService} onclick={serviceState.createService}>
            {serviceState.isCreatingService ? "Creating..." : "Create Service"}
          </button>
        </div>
      </div>

      {#if serviceState.saveConfirmationMessage}
        <p class="service-message success">{serviceState.saveConfirmationMessage}</p>
      {/if}

      {#if serviceState.loadConfirmationMessage}
        <p class="service-message success">{serviceState.loadConfirmationMessage}</p>
      {/if}

      {#if serviceState.serviceMessage}
        <p class="service-message">{serviceState.serviceMessage}</p>
      {/if}

      <ServiceBuilder
        items={serviceState.serviceItems}
        selectedItemId={serviceState.selectedServiceItemId}
        liveItemId={websocketState.liveState.currentItemId ?? null}
        themes={themesState.themes}
        themeUpdatingItemId={serviceState.themeUpdatingItemId}
        removingItemId={serviceState.removingServiceItemId}
        onSelectItem={handleSelectServiceItem}
        onMoveItem={serviceState.moveServiceItem}
        onRemoveItem={serviceState.removeServiceItem}
        onThemeChange={serviceState.updateServiceItemTheme}
      />
    </section>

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
      isConnected={isConnected}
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
