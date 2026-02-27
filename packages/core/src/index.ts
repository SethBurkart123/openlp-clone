export type BackgroundType = "solid" | "gradient" | "image";
export type TextAlign = "left" | "center" | "right";
export type ConnectionType = "display" | "control";

export interface BackgroundGradient {
  type: "linear" | "radial";
  colors: string[];
  angle?: number;
}

export interface ThemeDefinition {
  id: string;
  name: string;
  backgroundType: BackgroundType;
  backgroundColor?: string;
  backgroundGradient?: BackgroundGradient;
  backgroundImage?: string;
  fontFamily: string;
  fontSize: number;
  fontColor: string;
  textAlign: TextAlign;
  isDefault: boolean;
}

export interface Slide {
  id: string;
  pluginType: string;
  title?: string;
  content: unknown;
  themeId?: string;
}

export interface SlideType {
  id: string;
  label: string;
  description?: string;
}

export type SlideRenderer = (slide: Slide, theme: ThemeDefinition) => string | Promise<string>;

export interface PluginEditorInfo {
  id: string;
  label: string;
  description?: string;
}

export interface ThemeEngine {
  resolveTheme(themeId?: string): Promise<ThemeDefinition>;
}

export interface PluginContext {
  registerSlideType(type: SlideType, renderer: SlideRenderer): void;
  registerEditor(typeId: string, editor: PluginEditorInfo): void;
  getDB<T = unknown>(): T;
  getThemeEngine(): ThemeEngine;
}

export interface Plugin {
  name: string;
  version: string;
  initialize(context: PluginContext): Promise<void> | void;
  destroy(): Promise<void> | void;
}

export interface SyncMessage<TType extends string = string, TPayload = unknown> {
  type: TType;
  payload: TPayload;
}

export type SyncMessageType =
  | "slide:update"
  | "slide:transition"
  | "live:state"
  | "display:connect"
  | "display:disconnect";

export interface LiveStatePayload {
  state: "idle" | "live";
  slide: unknown | null;
  blanked: boolean;
}

export interface DisplayConnectPayload {
  clientId: string;
  connectionType: ConnectionType;
  reconnected: boolean;
}

export interface DisplayDisconnectPayload {
  clientId: string;
  connectionType: ConnectionType;
}

export interface SlideTransitionPayload {
  room?: ConnectionType;
  data: unknown;
}

export interface SyncPayloadByType {
  "slide:update": unknown;
  "slide:transition": SlideTransitionPayload | unknown;
  "live:state": LiveStatePayload;
  "display:connect": DisplayConnectPayload;
  "display:disconnect": DisplayDisconnectPayload;
}

export type SyncTypedMessage<TType extends SyncMessageType = SyncMessageType> = SyncMessage<
  TType,
  SyncPayloadByType[TType]
>;
