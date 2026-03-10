import { describe, expect, test, vi } from "vitest";
import { createConfirmationState, getPendingConfirmationCopy } from "./confirmation.svelte";

describe("confirmation state", () => {
  test("maps all supported action types to their confirmation copy", () => {
    expect(
      getPendingConfirmationCopy({
        type: "remove-service-item",
        itemId: "item-1",
        title: "Welcome"
      })
    ).toEqual({
      title: "Confirm service item removal",
      message: 'Remove "Welcome" from this service?',
      confirmLabel: "Remove"
    });

    expect(
      getPendingConfirmationCopy({
        type: "delete-custom-slides",
        item: { id: "set-1", title: "Slides", pluginType: "custom-slides" }
      })
    ).toEqual({
      title: "Confirm custom slide deletion",
      message: 'Delete "Slides"? This cannot be undone.',
      confirmLabel: "Delete"
    });

    expect(
      getPendingConfirmationCopy({
        type: "delete-song",
        item: { id: "song-1", title: "Amazing Grace", pluginType: "songs" }
      })
    ).toEqual({
      title: "Confirm song deletion",
      message: 'Delete "Amazing Grace"? This cannot be undone.',
      confirmLabel: "Delete"
    });

    expect(
      getPendingConfirmationCopy({
        type: "delete-image",
        item: { id: "img-1", title: "Cross", pluginType: "images" }
      })
    ).toEqual({
      title: "Confirm image deletion",
      message: 'Delete "Cross"? This cannot be undone.',
      confirmLabel: "Delete"
    });

    expect(
      getPendingConfirmationCopy({
        type: "delete-media",
        item: { id: "media-1", title: "Countdown.mp4", pluginType: "media" }
      })
    ).toEqual({
      title: "Confirm media deletion",
      message: 'Delete "Countdown.mp4"? This cannot be undone.',
      confirmLabel: "Delete"
    });

    expect(
      getPendingConfirmationCopy({
        type: "delete-theme",
        themeId: "theme-1",
        title: "Evening Theme"
      })
    ).toEqual({
      title: "Confirm theme deletion",
      message: 'Delete "Evening Theme"? This cannot be undone.',
      confirmLabel: "Delete"
    });
  });

  test("dismisses pending actions and dispatches the matching confirmation handler", async () => {
    const onDeleteSong = vi.fn(async () => undefined);
    const state = createConfirmationState({ onDeleteSong });

    state.open({
      type: "delete-song",
      item: { id: "song-1", title: "Amazing Grace", pluginType: "songs" }
    });

    expect(state.isOpen).toBe(true);
    expect(state.copy?.title).toBe("Confirm song deletion");

    await state.confirm();

    expect(onDeleteSong).toHaveBeenCalledWith({
      id: "song-1",
      title: "Amazing Grace",
      pluginType: "songs"
    });
    expect(state.pendingAction).toBeNull();
    expect(state.isOpen).toBe(false);

    state.open({
      type: "delete-theme",
      themeId: "theme-1",
      title: "Evening Theme"
    });
    state.dismiss();

    expect(state.pendingAction).toBeNull();
    expect(state.copy).toBeNull();
  });
});
