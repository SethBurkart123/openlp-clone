<script lang="ts">
  import ServiceBuilder from "$lib/components/service/ServiceBuilder.svelte";
  import type { ServiceState } from "$lib/state/service.svelte";
  import type { ThemeSummary } from "$lib/types";
  import type { ControlLiveState } from "$lib/types/live";

  interface Props {
    serviceState: ServiceState;
    themes: ThemeSummary[];
    liveState: ControlLiveState;
    onSelectItem: (itemId: string) => void;
  }

  let { serviceState, themes, liveState, onSelectItem }: Props = $props();
</script>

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
    liveItemId={liveState.currentItemId ?? null}
    {themes}
    themeUpdatingItemId={serviceState.themeUpdatingItemId}
    removingItemId={serviceState.removingServiceItemId}
    onSelectItem={onSelectItem}
    onMoveItem={serviceState.moveServiceItem}
    onRemoveItem={serviceState.removeServiceItem}
    onThemeChange={serviceState.updateServiceItemTheme}
  />
</section>

<style>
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

  @media (max-width: 760px) {
    .service-toolbar {
      flex-direction: column;
      align-items: stretch;
    }
  }
</style>
