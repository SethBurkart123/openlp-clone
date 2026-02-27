export type BackgroundType = "solid" | "gradient" | "image";
export type TextAlign = "left" | "center" | "right";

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
