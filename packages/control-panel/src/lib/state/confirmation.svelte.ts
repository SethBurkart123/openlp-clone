import type { LibraryItemSummary, PendingConfirmationAction, PendingConfirmationCopy } from "$lib/types";

export interface ConfirmationStateHandlers {
  onRemoveServiceItem?: (itemId: string, title: string) => void | Promise<void>;
  onDeleteCustomSlides?: (item: LibraryItemSummary) => void | Promise<void>;
  onDeleteSong?: (item: LibraryItemSummary) => void | Promise<void>;
  onDeleteImage?: (item: LibraryItemSummary) => void | Promise<void>;
  onDeleteMedia?: (item: LibraryItemSummary) => void | Promise<void>;
  onDeleteTheme?: (themeId: string, title: string) => void | Promise<void>;
}

export interface ConfirmationState {
  pendingAction: PendingConfirmationAction | null;
  copy: PendingConfirmationCopy | null;
  readonly isOpen: boolean;
  open: (action: PendingConfirmationAction) => void;
  dismiss: () => void;
  confirm: () => Promise<void>;
}

export const getPendingConfirmationCopy = (
  pendingAction: PendingConfirmationAction | null
): PendingConfirmationCopy | null => {
  if (!pendingAction) {
    return null;
  }

  if (pendingAction.type === "remove-service-item") {
    return {
      title: "Confirm service item removal",
      message: `Remove "${pendingAction.title}" from this service?`,
      confirmLabel: "Remove"
    };
  }

  if (pendingAction.type === "delete-custom-slides") {
    return {
      title: "Confirm custom slide deletion",
      message: `Delete "${pendingAction.item.title}"? This cannot be undone.`,
      confirmLabel: "Delete"
    };
  }

  if (pendingAction.type === "delete-song") {
    return {
      title: "Confirm song deletion",
      message: `Delete "${pendingAction.item.title}"? This cannot be undone.`,
      confirmLabel: "Delete"
    };
  }

  if (pendingAction.type === "delete-image") {
    return {
      title: "Confirm image deletion",
      message: `Delete "${pendingAction.item.title}"? This cannot be undone.`,
      confirmLabel: "Delete"
    };
  }

  if (pendingAction.type === "delete-media") {
    return {
      title: "Confirm media deletion",
      message: `Delete "${pendingAction.item.title}"? This cannot be undone.`,
      confirmLabel: "Delete"
    };
  }

  return {
    title: "Confirm theme deletion",
    message: `Delete "${pendingAction.title}"? This cannot be undone.`,
    confirmLabel: "Delete"
  };
};

export const createConfirmationState = (handlers: ConfirmationStateHandlers = {}): ConfirmationState => {
  let pendingAction = $state<PendingConfirmationAction | null>(null);

  const copy = $derived.by(() => getPendingConfirmationCopy(pendingAction));
  const isOpen = $derived.by(() => copy !== null);

  const open = (action: PendingConfirmationAction) => {
    pendingAction = action;
  };

  const dismiss = () => {
    pendingAction = null;
  };

  const confirm = async () => {
    const action = pendingAction;

    if (!action) {
      return;
    }

    pendingAction = null;

    if (action.type === "remove-service-item") {
      await handlers.onRemoveServiceItem?.(action.itemId, action.title);
      return;
    }

    if (action.type === "delete-custom-slides") {
      await handlers.onDeleteCustomSlides?.(action.item);
      return;
    }

    if (action.type === "delete-song") {
      await handlers.onDeleteSong?.(action.item);
      return;
    }

    if (action.type === "delete-image") {
      await handlers.onDeleteImage?.(action.item);
      return;
    }

    if (action.type === "delete-media") {
      await handlers.onDeleteMedia?.(action.item);
      return;
    }

    await handlers.onDeleteTheme?.(action.themeId, action.title);
  };

  return {
    get pendingAction() {
      return pendingAction;
    },
    get copy() {
      return copy;
    },
    get isOpen() {
      return isOpen;
    },
    open,
    dismiss,
    confirm
  };
};
