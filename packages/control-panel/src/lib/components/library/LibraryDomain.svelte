<script lang="ts">
  import LibraryPanel from "$lib/components/library/LibraryPanel.svelte";
  import type { ConfirmationState } from "$lib/state/confirmation.svelte";
  import type { EditorsState } from "$lib/state/editors.svelte";
  import type { LibraryState } from "$lib/state/library.svelte";
  import type { AddToServiceInput, LibraryItemSummary } from "$lib/types";
  import { customSlidesPluginId, imagesPluginId, mediaPluginId, songsPluginId } from "$lib/utils/constants";

  interface Props {
    libraryState: LibraryState;
    editorsState: EditorsState;
    confirmationState: ConfirmationState;
    onAddToService?: (input: AddToServiceInput) => void | Promise<void>;
  }

  let { libraryState, editorsState, confirmationState, onAddToService }: Props = $props();

  const managePluginIds = [customSlidesPluginId, songsPluginId, imagesPluginId, mediaPluginId];

  const openCreateManagedLibraryItem = () => {
    if (libraryState.selectedPluginId === songsPluginId) {
      editorsState.openCreateSongs();
      return;
    }

    if (libraryState.selectedPluginId === imagesPluginId) {
      void libraryState.uploadImage();
      return;
    }

    if (libraryState.selectedPluginId === mediaPluginId) {
      void libraryState.uploadMedia();
      return;
    }

    editorsState.openCreateCustomSlides();
  };

  const openEditManagedLibraryItem = (item: LibraryItemSummary) => {
    if (item.pluginType === songsPluginId) {
      void editorsState.openEditSongs(item);
      return;
    }

    if (item.pluginType === customSlidesPluginId) {
      void editorsState.openEditCustomSlides(item);
    }
  };

  const deleteManagedLibraryItem = (item: LibraryItemSummary) => {
    if (item.pluginType === songsPluginId) {
      confirmationState.open({
        type: "delete-song",
        item
      });
      return;
    }

    if (item.pluginType === imagesPluginId) {
      confirmationState.open({
        type: "delete-image",
        item
      });
      return;
    }

    if (item.pluginType === mediaPluginId) {
      confirmationState.open({
        type: "delete-media",
        item
      });
      return;
    }

    confirmationState.open({
      type: "delete-custom-slides",
      item
    });
  };
</script>

<LibraryPanel
  plugins={libraryState.plugins}
  selectedPluginId={libraryState.selectedPluginId}
  libraryItemsByPlugin={libraryState.libraryItemsByPlugin}
  addingContentId={libraryState.addingContentId}
  {managePluginIds}
  deletingContentId={libraryState.deletingContentId}
  songSearchQuery={libraryState.songsSearchQuery}
  imageGroupOptions={libraryState.imageGroupOptions}
  assigningImageId={libraryState.assigningImageId}
  creatingImageGroup={libraryState.creatingImageGroup}
  onAssignImageGroup={libraryState.assignImageGroup}
  onCreateImageGroup={libraryState.createImageGroup}
  onSongSearchQueryChange={libraryState.handleSongSearchQueryChange}
  onPluginSelect={libraryState.selectPlugin}
  onAddToService={onAddToService}
  onCreateItem={openCreateManagedLibraryItem}
  onEditItem={openEditManagedLibraryItem}
  onDeleteItem={deleteManagedLibraryItem}
/>
