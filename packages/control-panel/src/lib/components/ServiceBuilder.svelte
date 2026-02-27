<script lang="ts">
  import type { ServiceItemSummary } from "$lib/types";

  interface Props {
    items: ServiceItemSummary[];
  }

  let { items }: Props = $props();

  const hasItems = $derived(items.length > 0);
</script>

<section class="region" aria-label="Service builder panel">
  <header>
    <h2>Service Builder</h2>
    <p class="help">Build the running order for your service.</p>
  </header>

  {#if !hasItems}
    <div class="empty-state">
      <p class="title">Your service is empty.</p>
      <p>Start by selecting content from the Library Panel and adding it to this service.</p>
    </div>
  {:else}
    <ol class="items">
      {#each items as item}
        <li>
          <span>{item.title}</span>
          <small>{item.pluginType}</small>
        </li>
      {/each}
    </ol>
  {/if}
</section>

<style>
  .region {
    border: 1px solid #1f2937;
    border-radius: 0.75rem;
    padding: 0.85rem;
    background: #0f172a;
    min-height: 0;
  }

  h2 {
    margin: 0;
    font-size: 1rem;
    color: #f8fafc;
  }

  .help {
    margin: 0.35rem 0 0;
    color: #94a3b8;
    font-size: 0.85rem;
  }

  .empty-state {
    margin-top: 0.75rem;
    border: 1px dashed #334155;
    border-radius: 0.6rem;
    padding: 0.7rem;
    background: #0b1220;
    color: #cbd5e1;
  }

  .empty-state .title {
    margin: 0;
    color: #f8fafc;
    font-weight: 600;
  }

  .empty-state p {
    margin: 0.35rem 0 0;
  }

  .items {
    margin: 0.75rem 0 0;
    padding-left: 1.1rem;
    display: grid;
    gap: 0.55rem;
  }

  .items li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: #111827;
    border: 1px solid #334155;
    border-radius: 0.5rem;
    padding: 0.45rem 0.6rem;
  }

  .items small {
    color: #94a3b8;
    text-transform: capitalize;
  }
</style>
