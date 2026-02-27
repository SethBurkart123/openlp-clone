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
}

export type ControlConnectionStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected";

export type ControlLiveState = LiveStatePayload;
