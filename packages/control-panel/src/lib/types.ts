import type { LiveStatePayload } from "@worship-presenter/core";

export interface PluginSummary {
  id: string;
  name: string;
  version: string;
  label: string;
  description?: string;
}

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

export interface LibraryItemSummary {
  id: string;
  title: string;
  pluginType: string;
  slideCount?: number;
  createdAt?: string;
  updatedAt?: string;
  thumbnailUrl?: string;
  groupId?: string | null;
  groupName?: string | null;
  kind?: "image" | "group" | "video" | "audio";
  mimeType?: string;
  mediaType?: "video" | "audio";
  mediaTypeLabel?: string;
  durationSeconds?: number | null;
}

export interface ImageGroupSummary {
  id: string;
  name: string;
  createdAt: string;
  imageCount: number;
}

export interface ThemeSummary {
  id: string;
  name: string;
}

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

export interface ThemeGradient {
  type: "linear" | "radial";
  colors: string[];
  angle?: number;
}

export interface ThemeDetail extends ThemeSummary {
  backgroundType: "solid" | "gradient" | "image";
  backgroundColor?: string;
  backgroundGradient?: ThemeGradient;
  backgroundImage?: string;
  fontFamily: string;
  fontSize: number;
  fontColor: string;
  textAlign: "left" | "center" | "right";
  isDefault: boolean;
}

export interface AddToServiceInput {
  pluginType: string;
  contentId: string;
  title: string;
}

export type ControlConnectionStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";

export interface ControlLiveSlide {
  id?: string;
  pluginType?: string;
  contentId?: string;
  title?: string;
  text?: string;
  content?: unknown;
  html?: string;
  [key: string]: unknown;
}

export interface ControlLiveState extends LiveStatePayload {
  slide: ControlLiveSlide | null;
  nextSlide?: ControlLiveSlide | null;
  isLive?: boolean;
  currentServiceId?: string | null;
  currentItemId?: string | null;
  currentItemIndex?: number;
  currentSlideIndex?: number;
  mediaPlaybackState?: {
    mediaId: string | null;
    playbackState: "playing" | "paused" | "stopped";
    updatedAt: string;
  };
  updatedAt?: string;
}
