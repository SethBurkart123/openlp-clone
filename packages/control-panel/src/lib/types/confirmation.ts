import type { LibraryItemSummary } from "./library";

export type PendingConfirmationAction =
  | {
      type: "remove-service-item";
      itemId: string;
      title: string;
    }
  | {
      type: "delete-custom-slides";
      item: LibraryItemSummary;
    }
  | {
      type: "delete-song";
      item: LibraryItemSummary;
    }
  | {
      type: "delete-image";
      item: LibraryItemSummary;
    }
  | {
      type: "delete-media";
      item: LibraryItemSummary;
    }
  | {
      type: "delete-theme";
      themeId: string;
      title: string;
    };

export interface PendingConfirmationCopy {
  title: string;
  message: string;
  confirmLabel: string;
}
