<script lang="ts">
  import type { ServiceState } from "$lib/state/service.svelte";
  import { formatSavedAt } from "$lib/utils/service";

  interface Props {
    state: ServiceState;
  }

  let { state }: Props = $props();
</script>

<div
  class="service-load-overlay"
  role="presentation"
  tabindex="-1"
  onkeydown={(event) => {
    if (event.key === "Escape") {
      state.closeLoadDialog();
    }
  }}
  onclick={(event) => {
    if (event.currentTarget === event.target) {
      state.closeLoadDialog();
    }
  }}
>
  <div class="service-load-dialog" role="dialog" aria-modal="true" aria-label="Load saved service">
    <header>
      <h2>Load Saved Service</h2>
      <button type="button" class="close" onclick={state.closeLoadDialog} disabled={state.serviceLoading}>Close</button>
    </header>

    {#if state.savedServices.length === 0}
      <p class="empty">No saved services found.</p>
    {:else}
      <div class="load-layout">
        <div class="saved-files" role="listbox" aria-label="Saved service files">
          {#each state.savedServices as saved (saved.fileName)}
            <button
              type="button"
              class:selected={state.selectedSavedFileName === saved.fileName}
              onclick={() => void state.handleSavedFileSelection(saved.fileName)}
            >
              <strong>{saved.serviceName}</strong>
              <span>{saved.fileName}</span>
              <small>{saved.itemCount} items • {formatSavedAt(saved.savedAt)}</small>
            </button>
          {/each}
        </div>

        <div class="preview">
          {#if state.loadPreview}
            <h3>Preview: {state.loadPreview.serviceName}</h3>
            <p>{state.loadPreview.itemCount} items • {state.loadPreview.warningCount} warnings</p>
            <ol>
              {#each state.loadPreview.items as item (item.order + ':' + item.pluginType + ':' + item.contentId)}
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
      <button type="button" class="secondary" onclick={() => void state.refreshSavedServices()} disabled={state.savedServicesLoading || state.serviceLoading}>
        Refresh List
      </button>
      <button type="button" onclick={() => void state.confirmLoadService()} disabled={!state.selectedSavedFileName || state.serviceLoading}>
        {state.serviceLoading ? "Loading..." : "Load Service"}
      </button>
    </footer>
  </div>
</div>

<style>
  .service-load-overlay {
    position: fixed;
    inset: 0;
    background: rgba(2, 6, 23, 0.75);
    display: grid;
    place-items: center;
    padding: 1rem;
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
</style>
