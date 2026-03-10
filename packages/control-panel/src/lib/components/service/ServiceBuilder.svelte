<script lang="ts">
  import ThemeSelector from "$lib/components/service/ThemeSelector.svelte";
  import type { ServiceItemSummary, ThemeSummary } from "$lib/types";

  interface Props {
    items: ServiceItemSummary[];
    selectedItemId: string | null;
    liveItemId?: string | null;
    themes?: ThemeSummary[];
    themeUpdatingItemId?: string | null;
    removingItemId?: string | null;
    onSelectItem?: (itemId: string) => void;
    onMoveItem?: (itemId: string, direction: "up" | "down") => void;
    onRemoveItem?: (itemId: string) => void;
    onThemeChange?: (itemId: string, themeId: string | null) => void;
  }

  let {
    items,
    selectedItemId,
    liveItemId = null,
    themes = [],
    themeUpdatingItemId = null,
    removingItemId = null,
    onSelectItem,
    onMoveItem,
    onRemoveItem,
    onThemeChange
  }: Props = $props();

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
      {#each items as item, index (item.id)}
        <li class:selected={selectedItemId === item.id} class:live={liveItemId === item.id}>
          <div class="item-main-row">
            <button
              type="button"
              class="select-item"
              aria-label={`Select item ${item.title}`}
              onclick={() => onSelectItem?.(item.id)}
            >
              <span>{item.title}</span>
              <small>{item.pluginType}</small>
              {#if liveItemId === item.id}
                <em class="live-badge" aria-label="Live item">LIVE</em>
              {/if}
            </button>

            <div class="item-actions">
              <button
                type="button"
                aria-label={`Move ${item.title} up`}
                disabled={index === 0}
                onclick={() => onMoveItem?.(item.id, "up")}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={`Move ${item.title} down`}
                disabled={index === items.length - 1}
                onclick={() => onMoveItem?.(item.id, "down")}
              >
                ↓
              </button>
              <button
                type="button"
                class="remove"
                aria-label={`Remove ${item.title}`}
                disabled={removingItemId === item.id}
                onclick={() => onRemoveItem?.(item.id)}
              >
                {removingItemId === item.id ? "Removing..." : "Remove"}
              </button>
            </div>
          </div>

          <div class="item-theme-row">
            <ThemeSelector
              themes={themes}
              value={item.themeId}
              disabled={themeUpdatingItemId === item.id}
              onChange={(themeId) => onThemeChange?.(item.id, themeId)}
            />
          </div>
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
    display: flex;
    flex-direction: column;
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
    padding-left: 0;
    list-style: none;
    display: grid;
    gap: 0.55rem;
    overflow: auto;
  }

  .items li {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    background: #111827;
    border: 1px solid #334155;
    border-radius: 0.5rem;
    padding: 0.45rem 0.55rem;
  }

  .item-main-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .item-theme-row {
    display: flex;
    justify-content: flex-end;
  }

  .items li.selected {
    border-color: #38bdf8;
    box-shadow: 0 0 0 1px #0ea5e9 inset;
  }

  .items li.live {
    border-color: #22c55e;
    box-shadow: 0 0 0 1px #15803d inset;
  }

  .select-item {
    border: 0;
    padding: 0;
    margin: 0;
    background: transparent;
    color: inherit;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 0.5rem;
    flex: 1;
    cursor: pointer;
    text-align: left;
  }

  .select-item span {
    color: #f8fafc;
    font-size: 0.92rem;
  }

  .select-item small {
    color: #94a3b8;
    text-transform: capitalize;
    margin-left: auto;
  }

  .live-badge {
    margin-left: 0.35rem;
    border: 1px solid #15803d;
    background: #166534;
    color: #ecfdf5;
    border-radius: 999px;
    padding: 0.05rem 0.4rem;
    font-style: normal;
    font-size: 0.65rem;
    font-weight: 700;
    letter-spacing: 0.05em;
  }

  .item-actions {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  .item-actions button {
    border: 1px solid #334155;
    border-radius: 0.4rem;
    background: #1f2937;
    color: #f8fafc;
    font: inherit;
    font-size: 0.75rem;
    min-width: 1.9rem;
    padding: 0.25rem 0.35rem;
    cursor: pointer;
  }

  .item-actions button.remove {
    border-color: #7f1d1d;
    background: #991b1b;
    color: #fef2f2;
    min-width: auto;
    font-weight: 600;
  }

  .item-actions button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>
