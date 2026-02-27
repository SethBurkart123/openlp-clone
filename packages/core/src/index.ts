export type BackgroundType = "solid" | "gradient" | "image";
export type TextAlign = "left" | "center" | "right";
export type ConnectionType = "display" | "control";
export type ScreenConnectionStatus = "online" | "offline";

export enum TransitionType {
  Cut = "cut",
  Fade = "fade",
  SlideLeft = "slide-left",
  SlideRight = "slide-right"
}

export const DEFAULT_TRANSITION_TYPE = TransitionType.Fade;
export const TRANSITION_DURATION_MS = 300;

export const isTransitionType = (value: unknown): value is TransitionType => {
  return (
    value === TransitionType.Cut ||
    value === TransitionType.Fade ||
    value === TransitionType.SlideLeft ||
    value === TransitionType.SlideRight
  );
};

export const normalizeTransitionType = (value: unknown): TransitionType => {
  return isTransitionType(value) ? value : DEFAULT_TRANSITION_TYPE;
};

export const transitionTypes = [
  TransitionType.Cut,
  TransitionType.Fade,
  TransitionType.SlideLeft,
  TransitionType.SlideRight
] as const;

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

export interface ThemeResolutionInput {
  explicitThemeId?: string;
  serviceItemThemeId?: string;
}

export interface ThemeEngineDependencies {
  getThemeById(themeId: string): Promise<ThemeDefinition | null>;
  getDefaultTheme(): Promise<ThemeDefinition>;
}

const isNonEmptyString = (value: unknown): value is string => {
  return typeof value === "string" && value.trim().length > 0;
};

export const isThemeResolutionInput = (value: unknown): value is ThemeResolutionInput => {
  return typeof value === "object" && value !== null;
};

const normalizeThemeId = (value: unknown): string | null => {
  if (!isNonEmptyString(value)) {
    return null;
  }

  return value.trim();
};

const createCandidateThemeIds = (input?: string | ThemeResolutionInput): string[] => {
  if (!input) {
    return [];
  }

  if (typeof input === "string") {
    const directId = normalizeThemeId(input);
    return directId ? [directId] : [];
  }

  const candidates = [normalizeThemeId(input.explicitThemeId), normalizeThemeId(input.serviceItemThemeId)].filter(
    (candidate): candidate is string => candidate !== null
  );

  return [...new Set(candidates)];
};

export class DefaultThemeEngine implements ThemeEngine {
  private readonly getThemeByIdFn: ThemeEngineDependencies["getThemeById"];
  private readonly getDefaultThemeFn: ThemeEngineDependencies["getDefaultTheme"];

  public constructor(options: ThemeEngineDependencies) {
    this.getThemeByIdFn = options.getThemeById;
    this.getDefaultThemeFn = options.getDefaultTheme;
  }

  public async resolveTheme(input?: string | ThemeResolutionInput): Promise<ThemeDefinition> {
    for (const themeId of createCandidateThemeIds(input)) {
      const resolved = await this.getThemeByIdFn(themeId);

      if (resolved) {
        return resolved;
      }
    }

    return this.getDefaultThemeFn();
  }
}

export const createDefaultTheme = (overrides: Partial<ThemeDefinition> = {}): ThemeDefinition => {
  const theme: ThemeDefinition = {
    id: overrides.id ?? "default-theme",
    name: overrides.name ?? "Default Theme",
    backgroundType: overrides.backgroundType ?? "solid",
    fontFamily: overrides.fontFamily ?? "Inter",
    fontSize: overrides.fontSize ?? 48,
    fontColor: overrides.fontColor ?? "#ffffff",
    textAlign: overrides.textAlign ?? "center",
    isDefault: overrides.isDefault ?? true
  };

  if (theme.backgroundType === "solid") {
    theme.backgroundColor = overrides.backgroundColor ?? "#000000";
  }

  if (theme.backgroundType === "gradient" && overrides.backgroundGradient) {
    theme.backgroundGradient = overrides.backgroundGradient;
  }

  if (theme.backgroundType === "image" && overrides.backgroundImage) {
    theme.backgroundImage = overrides.backgroundImage;
  }

  return theme;
};

const escapeCssUrl = (value: string): string => {
  return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
};

const buildGradientCss = (gradient: BackgroundGradient | undefined): string | null => {
  if (!gradient || gradient.colors.length < 2) {
    return null;
  }

  const colors = gradient.colors.join(", ");

  if (gradient.type === "radial") {
    return `radial-gradient(circle, ${colors})`;
  }

  const angle = Number.isFinite(gradient.angle) ? gradient.angle : 180;
  return `linear-gradient(${angle}deg, ${colors})`;
};

export const buildThemeCss = (theme: ThemeDefinition): string => {
  const declarations = [
    "width: 100%;",
    "height: 100%;",
    `font-family: ${theme.fontFamily};`,
    `font-size: ${theme.fontSize}px;`,
    `color: ${theme.fontColor};`,
    `text-align: ${theme.textAlign};`
  ];

  if (theme.backgroundType === "solid") {
    declarations.push(`background-color: ${theme.backgroundColor ?? "#000000"};`);
  } else if (theme.backgroundType === "gradient") {
    const gradientCss = buildGradientCss(theme.backgroundGradient);

    if (gradientCss) {
      declarations.push(`background-image: ${gradientCss};`);
    } else {
      declarations.push(`background-color: ${theme.backgroundColor ?? "#000000"};`);
    }
  } else {
    const backgroundImage = normalizeThemeId(theme.backgroundImage);

    if (backgroundImage) {
      declarations.push(`background-image: url("${escapeCssUrl(backgroundImage)}");`);
      declarations.push("background-position: center;");
      declarations.push("background-repeat: no-repeat;");
      declarations.push("background-size: cover;");
    } else {
      declarations.push(`background-color: ${theme.backgroundColor ?? "#000000"};`);
    }
  }

  return declarations.join("\n");
};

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

export interface SlideResolverRequest {
  serviceId: string;
  serviceItemId: string;
  pluginType: string;
  contentId: string;
  themeId?: string | null;
}

export interface ResolvedSlide {
  id?: string;
  title?: string;
  text?: string;
  content?: unknown;
}

export type SlideResolver = (request: SlideResolverRequest) => ResolvedSlide[] | Promise<ResolvedSlide[]>;

export interface PluginEditorInfo {
  id: string;
  label: string;
  description?: string;
}

export interface ViewTemplateRenderContext {
  nextSlide: unknown | null;
  liveState: LiveStatePayload | null;
  screenId: string | null;
  screenName: string | null;
}

export interface ViewTemplate {
  id: string;
  name: string;
  description?: string;
  previewHtml?: string;
  render(slideData: unknown | null, context: ViewTemplateRenderContext): string;
}

export interface ThemeEngine {
  resolveTheme(input?: string | ThemeResolutionInput): Promise<ThemeDefinition>;
}

export interface PluginContext {
  registerSlideType(type: SlideType, renderer: SlideRenderer): void;
  registerSlideResolver(typeId: string, resolver: SlideResolver): void;
  registerEditor(typeId: string, editor: PluginEditorInfo): void;
  registerViewTemplate(template: ViewTemplate): void;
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
  | "slide:preload"
  | "live:state"
  | "live:media:play"
  | "live:media:pause"
  | "live:media:stop"
  | "display:connect"
  | "display:disconnect";

export interface MediaPlaybackStatePayload {
  mediaId: string | null;
  playbackState: "playing" | "paused" | "stopped";
  updatedAt: string;
}

export interface LiveStatePayload {
  state: "idle" | "live";
  slide: unknown | null;
  blanked: boolean;
  transitionType?: TransitionType;
  transitionDurationMs?: number;
  isLive?: boolean;
  nextSlide?: unknown | null;
  currentServiceId?: string | null;
  currentItemId?: string | null;
  currentItemIndex?: number;
  currentSlideIndex?: number;
  mediaPlaybackState?: MediaPlaybackStatePayload;
  updatedAt?: string;
}

export interface DisplayConnectPayload {
  clientId: string;
  connectionType: ConnectionType;
  reconnected: boolean;
  screen?: {
    screenId: string;
    screenName: string;
    assignedTemplate: string;
    connectionStatus: ScreenConnectionStatus;
  };
}

export interface DisplayDisconnectPayload {
  clientId: string;
  connectionType: ConnectionType;
  screen?: {
    screenId: string;
    screenName: string;
    assignedTemplate: string;
    connectionStatus: ScreenConnectionStatus;
  };
}

export interface SlideTransitionPayload {
  room?: ConnectionType;
  data: unknown;
}

export interface SyncPayloadByType {
  "slide:update": unknown;
  "slide:transition": SlideTransitionPayload | unknown;
  "slide:preload": unknown;
  "live:state": LiveStatePayload;
  "live:media:play": MediaPlaybackStatePayload;
  "live:media:pause": MediaPlaybackStatePayload;
  "live:media:stop": MediaPlaybackStatePayload;
  "display:connect": DisplayConnectPayload;
  "display:disconnect": DisplayDisconnectPayload;
}

export type SyncTypedMessage<TType extends SyncMessageType = SyncMessageType> = SyncMessage<
  TType,
  SyncPayloadByType[TType]
>;
