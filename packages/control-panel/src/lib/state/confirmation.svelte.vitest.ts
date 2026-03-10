import { describe, expect, test, vi } from "vitest";
import { createConfirmationState, getPendingConfirmationCopy } from "./confirmation.svelte";

describe("confirmation state", () => {
  test("returns null copy for null action", () => {
    expect(getPendingConfirmationCopy(null)).toBeNull();
  });

  test("confirm with no pending action is a no-op", async () => {
    const handlers = {
      onDeleteSong: vi.fn(),
      onRemoveServiceItem: vi.fn()
    };
    const state = createConfirmationState(handlers);

    await state.confirm();

    expect(handlers.onDeleteSong).not.toHaveBeenCalled();
    expect(handlers.onRemoveServiceItem).not.toHaveBeenCalled();
    expect(state.isOpen).toBe(false);
  });

  test("dispatches remove-service-item to the correct handler", async () => {
    const onRemoveServiceItem = vi.fn(async () => undefined);
    const state = createConfirmationState({ onRemoveServiceItem });

    state.open({
      type: "remove-service-item",
      itemId: "item-1",
      title: "Welcome"
    });

    expect(state.isOpen).toBe(true);
    await state.confirm();

    expect(onRemoveServiceItem).toHaveBeenCalledWith("item-1", "Welcome");
    expect(state.pendingAction).toBeNull();
  });

  test("dispatches delete-custom-slides to the correct handler", async () => {
    const onDeleteCustomSlides = vi.fn(async () => undefined);
    const state = createConfirmationState({ onDeleteCustomSlides });

    state.open({
      type: "delete-custom-slides",
      item: { id: "cs-1", title: "Slides", pluginType: "custom-slides" }
    });

    await state.confirm();
    expect(onDeleteCustomSlides).toHaveBeenCalledWith({ id: "cs-1", title: "Slides", pluginType: "custom-slides" });
  });

  test("dispatches delete-image to the correct handler", async () => {
    const onDeleteImage = vi.fn(async () => undefined);
    const state = createConfirmationState({ onDeleteImage });

    state.open({
      type: "delete-image",
      item: { id: "img-1", title: "Photo", pluginType: "images" }
    });

    await state.confirm();
    expect(onDeleteImage).toHaveBeenCalledWith({ id: "img-1", title: "Photo", pluginType: "images" });
  });

  test("dispatches delete-media to the correct handler", async () => {
    const onDeleteMedia = vi.fn(async () => undefined);
    const state = createConfirmationState({ onDeleteMedia });

    state.open({
      type: "delete-media",
      item: { id: "media-1", title: "Video.mp4", pluginType: "media" }
    });

    await state.confirm();
    expect(onDeleteMedia).toHaveBeenCalledWith({ id: "media-1", title: "Video.mp4", pluginType: "media" });
  });

  test("dispatches delete-theme to the correct handler", async () => {
    const onDeleteTheme = vi.fn(async () => undefined);
    const state = createConfirmationState({ onDeleteTheme });

    state.open({
      type: "delete-theme",
      themeId: "theme-1",
      title: "Evening"
    });

    await state.confirm();
    expect(onDeleteTheme).toHaveBeenCalledWith("theme-1", "Evening");
  });

  test("dismiss clears action without calling handlers", () => {
    const onDeleteSong = vi.fn();
    const state = createConfirmationState({ onDeleteSong });

    state.open({
      type: "delete-song",
      item: { id: "song-1", title: "Grace", pluginType: "songs" }
    });

    expect(state.isOpen).toBe(true);
    state.dismiss();

    expect(state.isOpen).toBe(false);
    expect(state.pendingAction).toBeNull();
    expect(onDeleteSong).not.toHaveBeenCalled();
  });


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
