export type ScreenConnectionStatus = "online" | "offline";

export interface ScreenSummary {
  screenId: string;
  screenName: string;
  assignedTemplate: string;
  connectionStatus: ScreenConnectionStatus;
  clientId: string | null;
}

export interface ViewTemplateOption {
  id: string;
  label: string;
  description?: string;
  previewHtml?: string;
}
