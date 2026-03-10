<script lang="ts">
  import ThemeManager from "$lib/components/themes/ThemeManager.svelte";
  import type { ThemesState } from "$lib/state/themes.svelte";

  interface Props {
    state: ThemesState;
    onDeleteTheme: (themeId: string) => void;
  }

  let { state, onDeleteTheme }: Props = $props();
</script>

<div
  class="theme-manager-overlay"
  role="presentation"
  tabindex="-1"
  onkeydown={(event) => {
    if (event.key === "Escape") {
      state.closeThemeManager();
    }
  }}
  onclick={(event) => {
    if (event.currentTarget === event.target) {
      state.closeThemeManager();
    }
  }}
>
  <div class="theme-manager-dialog" role="dialog" aria-modal="true" aria-label="Theme manager dialog">
    <ThemeManager
      state={state.themeManagerState}
      onClose={state.closeThemeManager}
      onRefresh={() => {
        void state.loadThemes();
      }}
      onOpenCreate={state.openCreateThemeEditor}
      onOpenEdit={state.openEditThemeEditor}
      onDelete={onDeleteTheme}
      onCloseEditor={state.closeThemeEditor}
      onSaveTheme={state.saveThemeFromEditor}
    />
  </div>
</div>

<style>
  .theme-manager-overlay {
    position: fixed;
    inset: 0;
    background: rgba(2, 6, 23, 0.75);
    display: grid;
    place-items: center;
    padding: 1rem;
    z-index: 30;
  }

  .theme-manager-dialog {
    width: min(980px, 100%);
    max-height: 92vh;
    overflow: auto;
  }
</style>
