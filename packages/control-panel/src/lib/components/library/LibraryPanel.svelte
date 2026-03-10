<script lang="ts">
  import type { AddToServiceInput, LibraryItemSummary, PluginSummary } from "$lib/types";

  interface Props {
    plugins: PluginSummary[];
    selectedPluginId: string | null;
    libraryItemsByPlugin: Record<string, LibraryItemSummary[]>;
    onPluginSelect?: (pluginId: string) => void;
    onAddToService?: (input: AddToServiceInput) => void;
    addingContentId: string | null;
    managePluginIds?: string[];
    deletingContentId?: string | null;
    songSearchQuery?: string;
    onSongSearchQueryChange?: (query: string) => void;
    imageGroupOptions?: Array<{ id: string; name: string; imageCount: number }>;
    assigningImageId?: string | null;
    creatingImageGroup?: boolean;
    onAssignImageGroup?: (imageId: string, groupId: string | null) => void;
    onCreateImageGroup?: () => void;
    onCreateItem?: () => void;
    onEditItem?: (item: LibraryItemSummary) => void;
    onDeleteItem?: (item: LibraryItemSummary) => void;
  }

  let {
    plugins,
    selectedPluginId,
    libraryItemsByPlugin,
    onPluginSelect,
    onAddToService,
    addingContentId,
    managePluginIds = [],
    deletingContentId = null,
    songSearchQuery = "",
    onSongSearchQueryChange,
    imageGroupOptions = [],
    assigningImageId = null,
    creatingImageGroup = false,
    onAssignImageGroup,
    onCreateImageGroup,
    onCreateItem,
    onEditItem,
    onDeleteItem
  }: Props = $props();

  const canManageSelectedPlugin = $derived.by(() => {
    if (!selectedPlugin?.id) {
      return false;
    }

    return managePluginIds.includes(selectedPlugin.id);
  });

  const hasPlugins = $derived.by(() => plugins.length > 0);

  const selectedPlugin = $derived.by(() => {
    if (plugins.length === 0) {
      return null;
    }

    const explicit = selectedPluginId
      ? plugins.find((plugin) => plugin.id === selectedPluginId)
      : null;

    return explicit ?? plugins[0] ?? null;
  });

  const selectedLibraryItems = $derived.by(() => {
    const pluginId = selectedPlugin?.id;

    if (!pluginId) {
      return [];
    }

    return libraryItemsByPlugin[pluginId] ?? [];
  });

  const isImagesSelected = $derived.by(() => selectedPlugin?.id === "images");
  const isMediaSelected = $derived.by(() => selectedPlugin?.id === "media");
  const isUploadSelected = $derived.by(() => isImagesSelected || isMediaSelected);
</script>

<section class="region library-panel" aria-label="Library panel">
  <header>
    <h2>Library Panel</h2>
    <p class="help">Browse active plugin libraries and add content to your service.</p>
  </header>

  {#if !hasPlugins}
    <div class="empty-state">
      <p class="title">No active plugins found.</p>
      <p>Enable or load a plugin to start building content libraries.</p>
    </div>
  {:else}
    <div class="tabs" role="tablist" aria-label="Plugin libraries">
      {#each plugins as plugin}
        <button
          type="button"
          role="tab"
          aria-selected={selectedPlugin?.id === plugin.id}
          class:active={selectedPlugin?.id === plugin.id}
          onclick={() => onPluginSelect?.(plugin.id)}
        >
          {plugin.label}
        </button>
      {/each}
    </div>

    {#if selectedPlugin}
      <div class="plugin-panel" role="tabpanel">
        <div class="plugin-header-row">
          <div>
            <h3>{selectedPlugin.label}</h3>
            {#if selectedPlugin.description}
              <p class="description">{selectedPlugin.description}</p>
            {/if}
          </div>

          {#if canManageSelectedPlugin}
            <div class="plugin-header-actions">
              {#if isImagesSelected}
                <button type="button" class="secondary create-button" onclick={() => onCreateImageGroup?.()} disabled={creatingImageGroup}>
                  {creatingImageGroup ? "Creating..." : "New Group"}
                </button>
              {/if}
              <button type="button" class="create-button" onclick={() => onCreateItem?.()}>
                {isUploadSelected ? "Upload" : "Create"}
              </button>
            </div>
          {/if}
        </div>

        {#if selectedPlugin.id === "songs"}
          <label class="search-field">
            <span>Search songs</span>
            <input
              aria-label="Search songs"
              type="search"
              value={songSearchQuery}
              placeholder="Search by title or lyrics"
              oninput={(event) => onSongSearchQueryChange?.((event.currentTarget as HTMLInputElement).value)}
            />
          </label>
        {/if}

        {#if selectedLibraryItems.length === 0}
          <div class="empty-state">
            <p class="title">No content in this library yet.</p>
            <p>Use this plugin's create flow to add your first item, then add it to the service.</p>
          </div>
        {:else}
          <ul class="library-items">
            {#each selectedLibraryItems as item}
              <li>
                <div class="item-info">
                  {#if item.thumbnailUrl}
                    <div class="thumb-wrap" aria-hidden="true">
                      <img class="thumb" src={item.thumbnailUrl} alt="" loading="lazy" />
                    </div>
                  {/if}

                  <div>
                    <p class="item-title">{item.title}</p>
                    <small>{item.pluginType}</small>
                    {#if item.slideCount !== undefined}
                      <small class="meta">{item.slideCount} slide{item.slideCount === 1 ? "" : "s"}</small>
                    {/if}
                    {#if item.mediaTypeLabel}
                      <small class="meta">Type: {item.mediaTypeLabel}</small>
                    {/if}
                    {#if item.durationSeconds !== undefined && item.durationSeconds !== null}
                      <small class="meta">Duration: {Math.floor(item.durationSeconds / 60)}:{String(item.durationSeconds % 60).padStart(2, "0")}</small>
                    {/if}
                  </div>
                </div>
                <div class="item-actions">
                  <button
                    type="button"
                    disabled={addingContentId === item.id || item.id.startsWith("temp-image:") || item.id.startsWith("temp-media:")}
                    aria-label={`Add ${item.title} to service`}
                    onclick={() =>
                      onAddToService?.({
                        pluginType: item.pluginType,
                        contentId: item.id,
                        title: item.title
                      })}
                  >
                    {#if addingContentId === item.id}
                      Adding...
                    {:else if item.id.startsWith("temp-image:") || item.id.startsWith("temp-media:")}
                      Upload pending
                    {:else}
                      Add to Service
                    {/if}
                  </button>

                  {#if isImagesSelected && item.kind === "image"}
                    <label class="group-assign">
                      <span>Group</span>
                      <select
                        aria-label={`Assign group for ${item.title}`}
                        disabled={assigningImageId === item.id}
                        value={item.groupId ?? ""}
                        onchange={(event) =>
                          onAssignImageGroup?.(
                            item.id,
                            ((event.currentTarget as HTMLSelectElement).value || null) as string | null
                          )}
                      >
                        <option value="">Ungrouped</option>
                        {#each imageGroupOptions as group}
                          <option value={group.id}>{group.name} ({group.imageCount})</option>
                        {/each}
                      </select>
                    </label>
                  {/if}

                  {#if canManageSelectedPlugin}
                    {#if !isImagesSelected && !isMediaSelected}
                      <button type="button" class="secondary" aria-label={`Edit ${item.title}`} onclick={() => onEditItem?.(item)}>
                        Edit
                      </button>
                    {/if}

                    {#if (!isImagesSelected || item.kind === "image") && (!isMediaSelected || item.kind === "video" || item.kind === "audio")}
                      <button
                        type="button"
                        class="danger"
                        aria-label={`Delete ${item.title}`}
                        disabled={deletingContentId === item.id}
                        onclick={() => onDeleteItem?.(item)}
                      >
                        {deletingContentId === item.id ? "Deleting..." : "Delete"}
                      </button>
                    {/if}
                  {/if}
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/if}
  {/if}
</section>

<style>
  .region {
    border: 1px solid #1f2937;
    border-radius: 0.75rem;
    padding: 0.85rem;
    background: #0f172a;
    display: flex;
    flex-direction: column;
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

  .tabs {
    margin-top: 0.75rem;
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }

  .tabs button {
    border: 1px solid #334155;
    border-radius: 0.5rem;
    background: #1e293b;
    color: #e2e8f0;
    padding: 0.35rem 0.55rem;
    font: inherit;
    cursor: pointer;
  }

  .tabs button.active {
    background: #0ea5e9;
    border-color: #0284c7;
    color: #082f49;
    font-weight: 600;
  }

  .plugin-panel {
    margin-top: 0.75rem;
    border-top: 1px solid #1f2937;
    padding-top: 0.75rem;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .plugin-header-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .plugin-header-actions {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }

  .create-button {
    border: 1px solid #1d4ed8;
    border-radius: 0.45rem;
    background: #2563eb;
    color: #eff6ff;
    font: inherit;
    font-size: 0.8rem;
    font-weight: 600;
    padding: 0.3rem 0.55rem;
    cursor: pointer;
  }

  .create-button.secondary {
    border-color: #334155;
    background: #1f2937;
    color: #f1f5f9;
  }

  .description {
    margin: 0.35rem 0 0;
    color: #cbd5e1;
    font-size: 0.85rem;
  }

  .search-field {
    margin-top: 0.7rem;
    display: grid;
    gap: 0.3rem;
    color: #cbd5e1;
    font-size: 0.8rem;
  }

  .search-field input {
    border: 1px solid #334155;
    border-radius: 0.45rem;
    background: #111827;
    color: #f8fafc;
    font: inherit;
    padding: 0.38rem 0.5rem;
  }

  .empty-state {
    margin-top: 0.7rem;
    border: 1px dashed #334155;
    border-radius: 0.6rem;
    padding: 0.7rem;
    color: #cbd5e1;
    background: #0b1220;
  }

  .empty-state .title {
    margin: 0;
    font-weight: 600;
    color: #f8fafc;
  }

  .empty-state p {
    margin: 0.35rem 0 0;
  }

  .library-items {
    list-style: none;
    margin: 0.7rem 0 0;
    padding: 0;
    display: grid;
    gap: 0.5rem;
    overflow: auto;
  }

  .library-items li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    border: 1px solid #334155;
    border-radius: 0.55rem;
    padding: 0.5rem 0.6rem;
    background: #111827;
  }

  .item-info {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    min-width: 0;
    flex: 1;
  }

  .thumb-wrap {
    width: 78px;
    height: 44px;
    border-radius: 0.45rem;
    overflow: hidden;
    border: 1px solid #334155;
    background: #030712;
    flex: 0 0 auto;
  }

  .thumb {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .item-title {
    margin: 0;
    color: #f8fafc;
    font-size: 0.9rem;
  }

  .library-items small {
    color: #94a3b8;
    text-transform: capitalize;
  }

  .library-items .meta {
    display: block;
    text-transform: none;
  }

  .item-actions {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .group-assign {
    display: inline-flex;
    align-items: center;
    gap: 0.28rem;
    border: 1px solid #334155;
    border-radius: 0.45rem;
    background: #0f172a;
    color: #cbd5e1;
    padding: 0.22rem 0.34rem;
    font-size: 0.74rem;
  }

  .group-assign span {
    opacity: 0.85;
  }

  .group-assign select {
    border: 1px solid #334155;
    border-radius: 0.35rem;
    background: #111827;
    color: #f8fafc;
    font: inherit;
    font-size: 0.74rem;
    padding: 0.22rem 0.3rem;
  }

  .library-items button {
    border: 1px solid #1d4ed8;
    border-radius: 0.45rem;
    background: #2563eb;
    color: #eff6ff;
    font: inherit;
    font-size: 0.82rem;
    font-weight: 600;
    padding: 0.35rem 0.55rem;
    cursor: pointer;
    white-space: nowrap;
  }

  .library-items button.secondary {
    border-color: #334155;
    background: #1f2937;
    color: #f1f5f9;
  }

  .library-items button.danger {
    border-color: #7f1d1d;
    background: #991b1b;
    color: #fee2e2;
  }

  .library-items button:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }
</style>
