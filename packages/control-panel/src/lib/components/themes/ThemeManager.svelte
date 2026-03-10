<script lang="ts">
  import ThemeEditor, { type ThemeEditorPayload } from "$lib/components/themes/ThemeEditor.svelte";
  import type { ThemeDetail, ThemeSummary } from "$lib/types";

  export interface ThemeManagerState {
    themes: ThemeSummary[];
    loading: boolean;
    deletingThemeId: string | null;
    saving: boolean;
    errorMessage: string | null;
    editorOpen: boolean;
    editorMode: "create" | "edit";
    editingTheme: ThemeDetail | null;
  }

  interface Props {
    state: ThemeManagerState;
    onClose?: () => void;
    onRefresh?: () => void;
    onOpenCreate?: () => void;
    onOpenEdit?: (themeId: string) => void;
    onDelete?: (themeId: string) => void;
    onCloseEditor?: () => void;
    onSaveTheme?: (payload: ThemeEditorPayload) => void | Promise<void>;
  }

  let {
    state,
    onClose,
    onRefresh,
    onOpenCreate,
    onOpenEdit,
    onDelete,
    onCloseEditor,
    onSaveTheme
  }: Props = $props();

  const heading = $derived.by(() => (state.editorMode === "edit" ? "Edit Theme" : "Create Theme"));
</script>

<section class="manager" aria-label="Theme manager panel">
  <header class="manager-header">
    <div>
      <h2>Theme Manager</h2>
      <p>Create, edit, and delete themes used in the service builder.</p>
    </div>

    <div class="toolbar-actions">
      <button type="button" class="ghost" onclick={() => onClose?.()} disabled={state.saving || state.loading}>
        Close
      </button>
      <button type="button" class="secondary" onclick={() => onRefresh?.()} disabled={state.loading || state.saving}>
        Refresh
      </button>
      <button type="button" class="primary" onclick={() => onOpenCreate?.()} disabled={state.saving}>
        New Theme
      </button>
    </div>
  </header>

  {#if state.errorMessage}
    <p class="error">{state.errorMessage}</p>
  {/if}

  {#if state.loading}
    <p class="status">Loading themes…</p>
  {:else if state.themes.length === 0}
    <div class="empty">
      <p class="title">No themes found.</p>
      <p>Create your first theme to start styling your slides.</p>
    </div>
  {:else}
    <ul class="theme-list" aria-label="Theme list">
      {#each state.themes as theme}
        <li>
          <span>{theme.name}</span>
          <div class="actions">
            <button type="button" class="secondary" onclick={() => onOpenEdit?.(theme.id)} disabled={state.saving}>
              Edit
            </button>
            <button
              type="button"
              class="danger"
              onclick={() => onDelete?.(theme.id)}
              disabled={state.deletingThemeId === theme.id || state.saving}
            >
              {state.deletingThemeId === theme.id ? "Deleting..." : "Delete"}
            </button>
          </div>
        </li>
      {/each}
    </ul>
  {/if}

  {#if state.editorOpen}
    <div class="editor-overlay" role="presentation">
      <div class="editor-dialog" role="dialog" aria-modal="true" aria-label={heading}>
        <ThemeEditor
          mode={state.editorMode}
          theme={state.editingTheme}
          isSaving={state.saving}
          onCancel={() => onCloseEditor?.()}
          onSave={(payload) => onSaveTheme?.(payload)}
        />
      </div>
    </div>
  {/if}
</section>

<style>
  .manager {
    border: 1px solid #1f2937;
    border-radius: 0.75rem;
    background: #0f172a;
    padding: 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
    min-height: 0;
  }

  .manager-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
  }

  h2 {
    margin: 0;
    color: #f8fafc;
    font-size: 1rem;
  }

  p {
    margin: 0.3rem 0 0;
    color: #94a3b8;
    font-size: 0.8rem;
  }

  .toolbar-actions {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }

  button {
    border: 1px solid #334155;
    border-radius: 0.45rem;
    background: #1f2937;
    color: #f8fafc;
    font: inherit;
    font-size: 0.8rem;
    font-weight: 600;
    padding: 0.35rem 0.58rem;
    cursor: pointer;
  }

  button.primary {
    border-color: #1d4ed8;
    background: #2563eb;
    color: #eff6ff;
  }

  button.secondary {
    border-color: #334155;
    background: #1f2937;
  }

  button.danger {
    border-color: #7f1d1d;
    background: #991b1b;
    color: #fee2e2;
  }

  button:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  .error {
    margin: 0;
    border: 1px solid #7f1d1d;
    border-radius: 0.5rem;
    background: #450a0a;
    color: #fecaca;
    padding: 0.45rem 0.55rem;
  }

  .status {
    margin: 0;
    color: #cbd5e1;
    font-size: 0.8rem;
  }

  .empty {
    border: 1px dashed #334155;
    border-radius: 0.6rem;
    padding: 0.65rem;
    background: #0b1220;
    color: #cbd5e1;
  }

  .empty .title {
    margin: 0;
    color: #f8fafc;
    font-weight: 600;
  }

  .theme-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.45rem;
    overflow: auto;
  }

  .theme-list li {
    border: 1px solid #334155;
    border-radius: 0.55rem;
    background: #111827;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    padding: 0.45rem 0.55rem;
    color: #f8fafc;
    font-size: 0.88rem;
  }

  .theme-list .actions {
    display: flex;
    align-items: center;
    gap: 0.3rem;
  }

  .editor-overlay {
    position: fixed;
    inset: 0;
    background: rgba(2, 6, 23, 0.75);
    display: grid;
    place-items: center;
    padding: 1rem;
    z-index: 25;
  }

  .editor-dialog {
    width: min(920px, 100%);
    max-height: 90vh;
    overflow: auto;
  }
</style>
