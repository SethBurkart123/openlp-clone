import type { LiveStatePayload } from "@worship-presenter/core";

export type ControlConnectionStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";

export type ControlMediaPlaybackStatus = "playing" | "paused" | "stopped";

export interface ControlMediaPlaybackState {
  mediaId: string | null;
  playbackState: ControlMediaPlaybackStatus;
  updatedAt: string;
}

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
  mediaPlaybackState?: ControlMediaPlaybackState;
  updatedAt?: string;
}
