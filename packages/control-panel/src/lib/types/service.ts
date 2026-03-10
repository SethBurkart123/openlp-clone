export interface ServiceItemSummary {
  id: string;
  title: string;
  pluginType: string;
  contentId: string;
  order: number;
  themeId: string | null;
}

export interface ServiceSummary {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceWithItems extends ServiceSummary {
  items: ServiceItemSummary[];
}

export interface AddToServiceInput {
  pluginType: string;
  contentId: string;
  title: string;
}

export interface ServiceItemsSnapshot {
  items: ServiceItemSummary[];
  selectedItemId: string | null;
}

export interface SavedServiceSummary {
  fileName: string;
  serviceName: string;
  savedAt: string;
  itemCount: number;
}

export interface PersistedPreviewItem {
  order: number;
  pluginType: string;
  contentId: string;
  themeId: string | null;
  title: string;
  metadata: unknown;
  warnings: string[];
  hasWarning: boolean;
}

export interface PersistedServicePreview {
  fileName: string;
  serviceName: string;
  savedAt: string;
  itemCount: number;
  warningCount: number;
  items: PersistedPreviewItem[];
}
