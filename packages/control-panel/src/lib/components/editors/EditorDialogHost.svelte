<script lang="ts">
  import CustomSlidesEditor from "$lib/components/editors/CustomSlidesEditor.svelte";
  import SongsEditor from "$lib/components/editors/SongsEditor.svelte";
  import type { EditorsState } from "$lib/state/editors.svelte";

  interface Props {
    state: EditorsState;
  }

  let { state }: Props = $props();

  const handleOverlayKeydown = (event: KeyboardEvent, onClose: () => void) => {
    if (event.key === "Escape") {
      onClose();
    }
  };

  const handleOverlayClick = (event: MouseEvent, onClose: () => void) => {
    if (event.currentTarget === event.target) {
      onClose();
    }
  };
</script>

{#if state.customSlidesOpen}
  <div
    class="editor-overlay"
    role="presentation"
    tabindex="-1"
    onkeydown={(event) => handleOverlayKeydown(event, state.closeCustomSlides)}
    onclick={(event) => handleOverlayClick(event, state.closeCustomSlides)}
  >
    <div class="editor-dialog" role="dialog" aria-modal="true" aria-label="Custom slides editor dialog">
      <CustomSlidesEditor
        title={state.customSlidesTitle}
        slides={state.customSlidesSlides}
        isSaving={state.customSlidesSaving}
        saveLabel={state.customSlidesMode === "edit" ? "Save Changes" : "Create Slide Set"}
        onTitleChange={state.setCustomSlidesTitle}
        onSlideTextChange={state.updateCustomSlideText}
        onAddSlide={state.addCustomSlide}
        onRemoveSlide={state.removeCustomSlide}
        onMoveSlide={state.moveCustomSlide}
        onCancel={state.closeCustomSlides}
        onSave={() => void state.saveCustomSlides()}
      />
    </div>
  </div>
{/if}

{#if state.songsOpen}
  <div
    class="editor-overlay"
    role="presentation"
    tabindex="-1"
    onkeydown={(event) => handleOverlayKeydown(event, state.closeSongs)}
    onclick={(event) => handleOverlayClick(event, state.closeSongs)}
  >
    <div class="editor-dialog" role="dialog" aria-modal="true" aria-label="Songs editor dialog">
      <SongsEditor
        title={state.songsTitle}
        author={state.songsAuthor}
        songKey={state.songsKey}
        copyright={state.songsCopyright}
        sections={state.songsSections}
        isSaving={state.songsSaving}
        saveLabel={state.songsMode === "edit" ? "Save Song" : "Create Song"}
        onTitleChange={state.setSongsTitle}
        onAuthorChange={state.setSongsAuthor}
        onKeyChange={state.setSongsKey}
        onCopyrightChange={state.setSongsCopyright}
        onAddSection={state.addSongSection}
        onSectionTypeChange={state.updateSongSectionType}
        onSectionLabelChange={state.updateSongSectionLabel}
        onSectionLyricsChange={state.updateSongSectionLyrics}
        onMoveSection={state.moveSongSection}
        onRemoveSection={state.removeSongSection}
        onCancel={state.closeSongs}
        onSave={() => void state.saveSongs()}
      />
    </div>
  </div>
{/if}

<style>
  .editor-overlay {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.7);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
    z-index: 20;
  }

  .editor-dialog {
    width: min(900px, 100%);
    max-height: 90vh;
    overflow: auto;
  }
</style>
