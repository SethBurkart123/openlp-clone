import {
  DEFAULT_TRANSITION_TYPE,
  TRANSITION_DURATION_MS,
  normalizeTransitionType,
  type ResolvedSlide,
  type SlideResolverRequest,
  type ThemeDefinition,
  type TransitionType
} from "@worship-presenter/core";
import { renderCustomSlide } from "@worship-presenter/plugin-custom-slides";
import { renderSongSlide } from "@worship-presenter/plugin-songs";
import { renderImageSlide } from "@worship-presenter/plugin-images";
import { renderMediaSlide } from "@worship-presenter/plugin-media";
import type { PluginManager } from "../plugin-manager";
import type { ServiceStore, ServiceWithItems, ServiceItemRecord } from "../services/store";
import type { ThemeStore } from "../themes/store";
import type { CustomSlidesStore } from "../plugins/custom-slides-store";
import type { MediaStore } from "../plugins/media-store";
import {
  createLiveStateMessage,
  type WebSocketSyncEngine
} from "../websocket/sync-engine";

const PRELOAD_MESSAGE_TYPE = "slide:preload";

interface MediaPlaybackState {
  mediaId: string | null;
  playbackState: "playing" | "paused" | "stopped";
  updatedAt: string;
}

const createStoppedMediaPlaybackState = (updatedAt: string = new Date(0).toISOString()): MediaPlaybackState => ({
  mediaId: null,
  playbackState: "stopped",
  updatedAt
});

export interface LiveSlide {
  id: string;
  serviceId: string;
  serviceItemId: string;
  itemIndex: number;
  slideIndex: number;
  pluginType: string;
  contentId: string;
  title: string;
  text: string;
  content: {
    text: string;
    title: string;
    html?: string;
  };
  html?: string;
  themeId: string;
  theme: ThemeDefinition;
  themeCss: string;
}

export interface LiveEngineState {
  state: "idle" | "live";
  isLive: boolean;
  isBlanked: boolean;
  mediaPlaybackState: MediaPlaybackState;
  transitionType: TransitionType;
  transitionDurationMs: number;
  currentServiceId: string | null;
  currentItemId: string | null;
  currentItemIndex: number;
  currentSlideIndex: number;
  slide: LiveSlide | null;
  nextSlide: LiveSlide | null;
  updatedAt: string;
}

export interface GoLiveInput {
  serviceId: string;
  itemId?: string;
  itemIndex?: number;
}

export interface GotoInput {
  serviceId?: string;
  itemId?: string;
  itemIndex?: number;
}

export interface TransitionSettingsInput {
  transitionType: TransitionType;
}

export interface LiveEngineDependencies {
  serviceStore: ServiceStore;
  themeStore: Pick<ThemeStore, "getThemeById" | "getDefaultTheme">;
  pluginManager: Pick<PluginManager, "resolveSlides">;
  syncEngine: WebSocketSyncEngine;
  customSlidesStore?: Pick<CustomSlidesStore, "getSlideSetById">;
  mediaStore?: Pick<MediaStore, "getMediaFileById">;
}

interface ResolvedServiceItemSlides {
  item: ServiceItemRecord;
  itemIndex: number;
  slides: ResolvedSlide[];
}

const ensureNonNegativeInteger = (value: number): number => {
  return Number.isInteger(value) && value >= 0 ? value : 0;
};

const sanitizeText = (value: string): string => {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : "Untitled Slide";
};

const formatPluginLabel = (pluginType: string): string => {
  return pluginType
    .split(/[-_\s]+/)
    .filter((segment) => segment.length > 0)
    .map((segment) => segment[0]?.toUpperCase() + segment.slice(1))
    .join(" ");
};

const escapeCssUrl = (value: string): string => {
  return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
};

const buildThemeCss = (theme: ThemeDefinition): string => {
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
    if (theme.backgroundGradient && theme.backgroundGradient.colors.length >= 2) {
      if (theme.backgroundGradient.type === "radial") {
        declarations.push(`background-image: radial-gradient(circle, ${theme.backgroundGradient.colors.join(", ")});`);
      } else {
        const angle = Number.isFinite(theme.backgroundGradient.angle) ? theme.backgroundGradient.angle : 180;
        declarations.push(
          `background-image: linear-gradient(${angle}deg, ${theme.backgroundGradient.colors.join(", ")});`
        );
      }
    } else {
      declarations.push(`background-color: ${theme.backgroundColor ?? "#000000"};`);
    }
  } else if (theme.backgroundType === "image" && theme.backgroundImage) {
    declarations.push(`background-image: url("${escapeCssUrl(theme.backgroundImage)}");`);
    declarations.push("background-position: center;");
    declarations.push("background-repeat: no-repeat;");
    declarations.push("background-size: cover;");
  } else {
    declarations.push(`background-color: ${theme.backgroundColor ?? "#000000"};`);
  }

  return declarations.join("\n");
};

const parseCustomSlidesSetId = (contentId: string): string | null => {
  if (/^[0-9]+$/.test(contentId)) {
    return contentId;
  }

  const prefixed = contentId.match(/^custom-slides:(\d+)$/);

  if (prefixed?.[1]) {
    return prefixed[1];
  }

  return null;
};

const parseMediaContentId = (contentId: string): string | null => {
  const trimmed = contentId.trim();

  if (/^[0-9]+$/.test(trimmed)) {
    return trimmed;
  }

  const prefixed = trimmed.match(/^media:(\d+)$/);

  if (prefixed?.[1]) {
    return prefixed[1];
  }

  return null;
};

const createFallbackSlides = async (
  item: ServiceItemRecord,
  customSlidesStore: Pick<CustomSlidesStore, "getSlideSetById"> | undefined
): Promise<ResolvedSlide[]> => {
  if (item.pluginType === "custom-slides" && customSlidesStore) {
    const setId = parseCustomSlidesSetId(item.contentId);

    if (setId) {
      const slideSet = await customSlidesStore.getSlideSetById(setId);

      if (slideSet && slideSet.slides.length > 0) {
        return slideSet.slides
          .slice()
          .sort((left, right) => left.order - right.order)
          .map((slide, index) => ({
            id: `${item.serviceId}:${item.id}:${index}`,
            title: slideSet.title,
            text: slide.text,
            content: {
              title: slideSet.title,
              text: slide.text
            }
          }));
      }
    }
  }

  const baseLabel = formatPluginLabel(item.pluginType);
  return [
    {
      id: `${item.serviceId}:${item.id}:0`,
      title: `${baseLabel} • ${item.contentId}`,
      text: `${baseLabel} • ${item.contentId}`,
      content: {
        title: `${baseLabel} • ${item.contentId}`,
        text: `${baseLabel} • ${item.contentId}`
      }
    }
  ];
};

const readResolvedTitle = (resolved: ResolvedSlide, item: ServiceItemRecord): string => {
  const fromTitle = typeof resolved.title === "string" ? resolved.title.trim() : "";

  if (fromTitle.length > 0) {
    return fromTitle;
  }

  const content = resolved.content;

  if (typeof content === "object" && content !== null && typeof (content as { title?: unknown }).title === "string") {
    const contentTitle = (content as { title: string }).title.trim();

    if (contentTitle.length > 0) {
      return contentTitle;
    }
  }

  return `${formatPluginLabel(item.pluginType)} • ${item.contentId}`;
};

const readResolvedText = (resolved: ResolvedSlide, fallbackTitle: string): string => {
  const fromText = typeof resolved.text === "string" ? resolved.text.trim() : "";

  if (fromText.length > 0) {
    return fromText;
  }

  const content = resolved.content;

  if (typeof content === "object" && content !== null) {
    const contentRecord = content as Record<string, unknown>;

    for (const key of ["text", "lyrics", "body", "title"]) {
      const candidate = contentRecord[key];

      if (typeof candidate === "string" && candidate.trim().length > 0) {
        return candidate.trim();
      }
    }
  }

  return sanitizeText(fallbackTitle);
};

export class LiveEngine {
  private readonly serviceStore: LiveEngineDependencies["serviceStore"];
  private readonly themeStore: LiveEngineDependencies["themeStore"];
  private readonly pluginManager: LiveEngineDependencies["pluginManager"];
  private readonly customSlidesStore: LiveEngineDependencies["customSlidesStore"];
  private readonly mediaStore: LiveEngineDependencies["mediaStore"];
  private readonly syncEngine: WebSocketSyncEngine;

  private state: LiveEngineState = {
    state: "idle",
    isLive: false,
    isBlanked: false,
    mediaPlaybackState: createStoppedMediaPlaybackState(),
    transitionType: DEFAULT_TRANSITION_TYPE,
    transitionDurationMs: TRANSITION_DURATION_MS,
    currentServiceId: null,
    currentItemId: null,
    currentItemIndex: 0,
    currentSlideIndex: 0,
    slide: null,
    nextSlide: null,
    updatedAt: new Date(0).toISOString()
  };

  public constructor(dependencies: LiveEngineDependencies) {
    this.serviceStore = dependencies.serviceStore;
    this.themeStore = dependencies.themeStore;
    this.pluginManager = dependencies.pluginManager;
    this.customSlidesStore = dependencies.customSlidesStore;
    this.mediaStore = dependencies.mediaStore;
    this.syncEngine = dependencies.syncEngine;
  }

  public getState(): LiveEngineState {
    return {
      ...this.state,
      slide: this.state.slide ? { ...this.state.slide } : null,
      nextSlide: this.state.nextSlide ? { ...this.state.nextSlide } : null
    };
  }

  public async goLive(input: GoLiveInput): Promise<LiveEngineState> {
    const service = await this.requireService(input.serviceId);

    if (service.items.length === 0) {
      throw new Error("Cannot go live with an empty service");
    }

    const itemIndex = this.resolveItemIndex(service, {
      ...(input.itemId ? { itemId: input.itemId } : {}),
      ...(input.itemIndex !== undefined ? { itemIndex: input.itemIndex } : {})
    });

    return this.applyPosition({
      service,
      itemIndex,
      slideIndex: 0,
      blanked: false,
      emitPreload: true
    });
  }

  public async goto(input: GotoInput): Promise<LiveEngineState> {
    const serviceId = input.serviceId ?? this.state.currentServiceId;

    if (!serviceId) {
      return this.getState();
    }

    const service = await this.requireService(serviceId);

    if (service.items.length === 0) {
      return this.setIdleState();
    }

    const itemIndex = this.resolveItemIndex(service, {
      ...(input.itemId ? { itemId: input.itemId } : {}),
      ...(input.itemIndex !== undefined ? { itemIndex: input.itemIndex } : {})
    });

    return this.applyPosition({
      service,
      itemIndex,
      slideIndex: 0,
      blanked: false,
      emitPreload: true
    });
  }

  public async next(): Promise<LiveEngineState> {
    if (!this.state.isLive || !this.state.currentServiceId) {
      return this.getState();
    }

    const service = await this.requireService(this.state.currentServiceId);

    if (service.items.length === 0) {
      return this.setIdleState();
    }

    const currentItemIndex = this.clampItemIndex(service, this.state.currentItemIndex);
    const currentResolvedItem = await this.resolveServiceItemSlides(service, currentItemIndex);
    const currentSlideCount = currentResolvedItem.slides.length;

    if (this.state.currentSlideIndex + 1 < currentSlideCount) {
      return this.applyPosition({
        service,
        itemIndex: currentItemIndex,
        slideIndex: this.state.currentSlideIndex + 1,
        blanked: this.state.isBlanked,
        emitPreload: true
      });
    }

    if (currentItemIndex + 1 >= service.items.length) {
      return this.getState();
    }

    return this.applyPosition({
      service,
      itemIndex: currentItemIndex + 1,
      slideIndex: 0,
      blanked: this.state.isBlanked,
      emitPreload: true
    });
  }

  public async prev(): Promise<LiveEngineState> {
    if (!this.state.isLive || !this.state.currentServiceId) {
      return this.getState();
    }

    const service = await this.requireService(this.state.currentServiceId);

    if (service.items.length === 0) {
      return this.setIdleState();
    }

    const currentItemIndex = this.clampItemIndex(service, this.state.currentItemIndex);

    if (this.state.currentSlideIndex > 0) {
      return this.applyPosition({
        service,
        itemIndex: currentItemIndex,
        slideIndex: this.state.currentSlideIndex - 1,
        blanked: this.state.isBlanked,
        emitPreload: true
      });
    }

    if (currentItemIndex === 0) {
      return this.getState();
    }

    const previousItemIndex = currentItemIndex - 1;
    const previousResolvedItem = await this.resolveServiceItemSlides(service, previousItemIndex);

    return this.applyPosition({
      service,
      itemIndex: previousItemIndex,
      slideIndex: Math.max(previousResolvedItem.slides.length - 1, 0),
      blanked: this.state.isBlanked,
      emitPreload: true
    });
  }

  public async blank(): Promise<LiveEngineState> {
    if (!this.state.isLive) {
      return this.getState();
    }

    this.state = {
      ...this.state,
      isBlanked: !this.state.isBlanked,
      updatedAt: new Date().toISOString()
    };

    this.broadcastLiveState();
    return this.getState();
  }

  public setTransition(input: TransitionSettingsInput): LiveEngineState {
    const transitionType = normalizeTransitionType(input.transitionType);

    this.state = {
      ...this.state,
      transitionType,
      transitionDurationMs: TRANSITION_DURATION_MS,
      updatedAt: new Date().toISOString()
    };

    this.broadcastLiveState();
    return this.getState();
  }

  public getMediaPlaybackState(): MediaPlaybackState {
    return { ...this.state.mediaPlaybackState };
  }

  public async setMediaPlaybackState(nextPlaybackState: MediaPlaybackState): Promise<LiveEngineState> {
    const requestedMediaId = nextPlaybackState.mediaId?.trim() || null;
    const playbackState = nextPlaybackState.playbackState;
    const updatedAt = nextPlaybackState.updatedAt.trim().length > 0 ? nextPlaybackState.updatedAt : new Date().toISOString();

    const currentSlide = this.state.slide;
    const currentSlideMediaId = currentSlide?.pluginType === "media" ? parseMediaContentId(currentSlide.contentId) : null;
    const targetMediaId = requestedMediaId ?? currentSlideMediaId;

    let mediaSlide: LiveSlide | null = null;

    if (targetMediaId !== null) {
      const mediaRecord = await this.mediaStore?.getMediaFileById(targetMediaId);

      if (!mediaRecord) {
        throw new Error("Media not found");
      }

      if (!currentSlide || currentSlide.pluginType !== "media" || currentSlideMediaId !== targetMediaId) {
        throw new Error("Media item is not currently live");
      }

      mediaSlide = await this.buildMediaPlaybackSlide(currentSlide, mediaRecord, playbackState);
    } else if (playbackState !== "stopped") {
      throw new Error("Media item is not currently live");
    }

    this.state = {
      ...this.state,
      mediaPlaybackState: {
        mediaId: playbackState === "stopped" ? null : targetMediaId,
        playbackState,
        updatedAt
      },
      ...(mediaSlide ? { slide: mediaSlide } : {}),
      updatedAt: new Date().toISOString()
    };

    this.broadcastLiveState();
    return this.getState();
  }

  private async applyPosition(options: {
    service: ServiceWithItems;
    itemIndex: number;
    slideIndex: number;
    blanked: boolean;
    emitPreload: boolean;
  }): Promise<LiveEngineState> {
    const itemIndex = this.clampItemIndex(options.service, options.itemIndex);
    const resolvedItem = await this.resolveServiceItemSlides(options.service, itemIndex);
    const slideCount = resolvedItem.slides.length;

    const slideIndex = Math.min(ensureNonNegativeInteger(options.slideIndex), Math.max(0, slideCount - 1));

    const slide = await this.createSlide(options.service, resolvedItem, slideIndex);
    const nextPosition = await this.resolveNextPosition(options.service, itemIndex, slideIndex, resolvedItem);
    const nextSlide =
      nextPosition === null
        ? null
        : await this.createSlide(options.service, nextPosition.resolvedItem, nextPosition.slideIndex);

    const resolvedMediaId =
      resolvedItem.item.pluginType === "media" ? parseMediaContentId(resolvedItem.item.contentId) : null;

    const currentSlideMediaId =
      this.state.slide?.pluginType === "media" ? parseMediaContentId(this.state.slide.contentId) : null;
    const isLeavingPlayingMedia =
      currentSlideMediaId !== null &&
      this.state.mediaPlaybackState.mediaId === currentSlideMediaId &&
      this.state.mediaPlaybackState.playbackState === "playing";

    if (isLeavingPlayingMedia) {
      this.syncEngine.broadcast(
        {
          type: "live:media:pause",
          payload: {
            mediaId: this.state.mediaPlaybackState.mediaId,
            playbackState: "paused",
            updatedAt: new Date().toISOString()
          }
        },
        "display"
      );
    }

    const nextPlaybackState =
      resolvedItem.item.pluginType === "media" && resolvedMediaId
        ? {
            mediaId: resolvedMediaId,
            playbackState: "playing" as const,
            updatedAt: new Date().toISOString()
          }
        : currentSlideMediaId !== null
          ? {
              mediaId: this.state.mediaPlaybackState.mediaId,
              playbackState: "paused" as const,
              updatedAt: new Date().toISOString()
            }
          : this.state.mediaPlaybackState;

    this.state = {
      state: "live",
      isLive: true,
      isBlanked: options.blanked,
      mediaPlaybackState: nextPlaybackState,
      transitionType: this.state.transitionType,
      transitionDurationMs: this.state.transitionDurationMs,
      currentServiceId: options.service.id,
      currentItemId: resolvedItem.item.id,
      currentItemIndex: itemIndex,
      currentSlideIndex: slideIndex,
      slide,
      nextSlide,
      updatedAt: new Date().toISOString()
    };

    this.broadcastLiveState();

    if (
      resolvedItem.item.pluginType === "media" &&
      resolvedMediaId &&
      nextPlaybackState.playbackState === "playing"
    ) {
      this.syncEngine.broadcast(
        {
          type: "live:media:play",
          payload: {
            mediaId: nextPlaybackState.mediaId,
            playbackState: "playing",
            updatedAt: nextPlaybackState.updatedAt
          }
        },
        "display"
      );
    }

    if (options.emitPreload && nextSlide) {
      this.broadcastPreload({
        serviceId: options.service.id,
        from: {
          itemIndex,
          slideIndex
        },
        next: {
          itemIndex: nextPosition?.itemIndex ?? itemIndex,
          slideIndex: nextPosition?.slideIndex ?? slideIndex
        },
        nextSlide
      });
    }

    return this.getState();
  }

  private async resolveServiceItemSlides(
    service: ServiceWithItems,
    itemIndex: number
  ): Promise<ResolvedServiceItemSlides> {
    const item = service.items[itemIndex];

    if (!item) {
      throw new Error("Service item not found");
    }

    const request: SlideResolverRequest = {
      serviceId: service.id,
      serviceItemId: item.id,
      pluginType: item.pluginType,
      contentId: item.contentId,
      ...(item.themeId ? { themeId: item.themeId } : {})
    };

    const resolved = await this.pluginManager.resolveSlides(request);
    const normalized = Array.isArray(resolved) ? resolved : [];
    const slides = normalized.length > 0 ? normalized : await createFallbackSlides(item, this.customSlidesStore);

    return {
      item,
      itemIndex,
      slides
    };
  }

  private async createSlide(
    service: ServiceWithItems,
    resolvedItem: ResolvedServiceItemSlides,
    slideIndex: number
  ): Promise<LiveSlide> {
    const { item } = resolvedItem;
    const theme = await this.resolveThemeForItem(item);
    const themeCss = buildThemeCss(theme);

    const resolved = resolvedItem.slides[slideIndex] ?? resolvedItem.slides[0]!;
    const title = sanitizeText(readResolvedTitle(resolved, item));
    const text = sanitizeText(readResolvedText(resolved, title));
    const slideId =
      typeof resolved.id === "string" && resolved.id.trim().length > 0
        ? resolved.id.trim()
        : `${service.id}:${item.id}:${slideIndex}`;

    let html: string | undefined;

    if (item.pluginType === "custom-slides") {
      html = await renderCustomSlide(
        {
          id: slideId,
          pluginType: item.pluginType,
          title,
          content: {
            title,
            text
          },
          ...(item.themeId ? { themeId: item.themeId } : {})
        },
        theme
      );
    } else if (item.pluginType === "songs") {
      const sectionContent = typeof resolved.content === "object" && resolved.content !== null ? (resolved.content as Record<string, unknown>) : {};

      html = await renderSongSlide(
        {
          id: slideId,
          pluginType: item.pluginType,
          title,
          content: {
            title,
            text,
            songTitle: typeof sectionContent.songTitle === "string" ? sectionContent.songTitle : title,
            sectionLabel: typeof sectionContent.sectionLabel === "string" ? sectionContent.sectionLabel : "",
            sectionType: typeof sectionContent.sectionType === "string" ? sectionContent.sectionType : "verse",
            lyrics: typeof sectionContent.lyrics === "string" ? sectionContent.lyrics : text
          },
          ...(item.themeId ? { themeId: item.themeId } : {})
        },
        theme
      );
    } else if (item.pluginType === "images") {
      const imageContent = typeof resolved.content === "object" && resolved.content !== null ? (resolved.content as Record<string, unknown>) : {};

      html = await renderImageSlide(
        {
          id: slideId,
          pluginType: item.pluginType,
          title,
          content: {
            title,
            text,
            imageId: typeof imageContent.imageId === "string" ? imageContent.imageId : null,
            groupId: typeof imageContent.groupId === "string" ? imageContent.groupId : null,
            filename: typeof imageContent.filename === "string" ? imageContent.filename : title,
            path: typeof imageContent.path === "string" ? imageContent.path : "",
            imageUrl:
              typeof imageContent.imageUrl === "string"
                ? imageContent.imageUrl
                : typeof imageContent.path === "string"
                  ? imageContent.path
                  : "",
            caption: typeof imageContent.caption === "string" ? imageContent.caption : title
          },
          ...(item.themeId ? { themeId: item.themeId } : {})
        },
        theme
      );
    } else if (item.pluginType === "media") {
      const mediaContent = typeof resolved.content === "object" && resolved.content !== null ? (resolved.content as Record<string, unknown>) : {};
      const mediaIdCandidate = typeof mediaContent.mediaId === "string" ? mediaContent.mediaId : item.contentId;
      const mediaId = parseMediaContentId(mediaIdCandidate) ?? mediaIdCandidate;
      const playbackState =
        this.state.mediaPlaybackState.mediaId === parseMediaContentId(mediaId)
          ? this.state.mediaPlaybackState.playbackState
          : "playing";

      html = await renderMediaSlide(
        {
          id: slideId,
          pluginType: item.pluginType,
          title,
          content: {
            title,
            text,
            mediaId,
            filename: typeof mediaContent.filename === "string" ? mediaContent.filename : title,
            path: typeof mediaContent.path === "string" ? mediaContent.path : "",
            mediaUrl:
              typeof mediaContent.mediaUrl === "string"
                ? mediaContent.mediaUrl
                : typeof mediaContent.path === "string"
                  ? mediaContent.path
                  : "",
            mimeType: typeof mediaContent.mimeType === "string" ? mediaContent.mimeType : "",
            mediaType: typeof mediaContent.mediaType === "string" ? mediaContent.mediaType : "",
            duration: typeof mediaContent.duration === "number" ? mediaContent.duration : null,
            playbackState
          },
          ...(item.themeId ? { themeId: item.themeId } : {})
        },
        theme
      );
    }

    return {
      id: slideId,
      serviceId: service.id,
      serviceItemId: item.id,
      itemIndex: resolvedItem.itemIndex,
      slideIndex,
      pluginType: item.pluginType,
      contentId: item.contentId,
      title,
      text,
      content: {
        title,
        text,
        ...(html ? { html } : {})
      },
      themeId: theme.id,
      theme,
      themeCss,
      ...(html ? { html } : {})
    };
  }

  private async buildMediaPlaybackSlide(
    currentSlide: LiveSlide,
    mediaRecord: { id: string; filename: string; path: string; mimeType: string; mediaType: "video" | "audio"; duration: number | null },
    playbackState: "playing" | "paused" | "stopped"
  ): Promise<LiveSlide> {
    const html = await renderMediaSlide(
      {
        id: currentSlide.id,
        pluginType: "media",
        title: mediaRecord.filename,
        content: {
          title: mediaRecord.filename,
          text: mediaRecord.filename,
          mediaId: mediaRecord.id,
          filename: mediaRecord.filename,
          path: mediaRecord.path,
          mediaUrl: mediaRecord.path,
          mimeType: mediaRecord.mimeType,
          mediaType: mediaRecord.mediaType,
          duration: mediaRecord.duration,
          playbackState
        }
      },
      currentSlide.theme
    );

    return {
      ...currentSlide,
      title: mediaRecord.filename,
      text: mediaRecord.filename,
      contentId: mediaRecord.id,
      content: {
        title: mediaRecord.filename,
        text: mediaRecord.filename,
        html
      },
      html
    };
  }

  private async resolveThemeForItem(item: ServiceItemRecord): Promise<ThemeDefinition> {
    if (item.themeId) {
      const explicit = await this.themeStore.getThemeById(item.themeId);
      if (explicit) {
        return explicit;
      }
    }

    return this.themeStore.getDefaultTheme();
  }

  private async resolveNextPosition(
    service: ServiceWithItems,
    itemIndex: number,
    slideIndex: number,
    currentResolvedItem: ResolvedServiceItemSlides
  ): Promise<{ itemIndex: number; slideIndex: number; resolvedItem: ResolvedServiceItemSlides } | null> {
    const slideCount = currentResolvedItem.slides.length;

    if (slideIndex + 1 < slideCount) {
      return {
        itemIndex,
        slideIndex: slideIndex + 1,
        resolvedItem: currentResolvedItem
      };
    }

    if (itemIndex + 1 >= service.items.length) {
      return null;
    }

    const nextItemIndex = itemIndex + 1;
    const nextResolvedItem = await this.resolveServiceItemSlides(service, nextItemIndex);

    return {
      itemIndex: nextItemIndex,
      slideIndex: 0,
      resolvedItem: nextResolvedItem
    };
  }

  private resolveItemIndex(
    service: ServiceWithItems,
    selector: {
      itemId?: string;
      itemIndex?: number;
    }
  ): number {
    if (selector.itemId) {
      const byId = service.items.findIndex((item) => item.id === selector.itemId);
      if (byId >= 0) {
        return byId;
      }
    }

    if (typeof selector.itemIndex === "number" && Number.isInteger(selector.itemIndex)) {
      return this.clampItemIndex(service, selector.itemIndex);
    }

    return 0;
  }

  private clampItemIndex(service: ServiceWithItems, index: number): number {
    if (service.items.length === 0) {
      return 0;
    }

    if (index < 0) {
      return 0;
    }

    if (index >= service.items.length) {
      return service.items.length - 1;
    }

    return index;
  }

  private async requireService(serviceId: string): Promise<ServiceWithItems> {
    const service = await this.serviceStore.getServiceById(serviceId);

    if (!service) {
      throw new Error("Service not found");
    }

    return service;
  }

  private setIdleState(): LiveEngineState {
    this.state = {
      state: "idle",
      isLive: false,
      isBlanked: false,
      transitionType: this.state.transitionType,
      transitionDurationMs: this.state.transitionDurationMs,
      currentServiceId: null,
      currentItemId: null,
      mediaPlaybackState: createStoppedMediaPlaybackState(),
      currentItemIndex: 0,
      currentSlideIndex: 0,
      slide: null,
      nextSlide: null,
      updatedAt: new Date().toISOString()
    };

    this.broadcastLiveState();

    return this.getState();
  }

  private broadcastLiveState(): void {
    const payload = {
      state: this.state.state,
      blanked: this.state.isBlanked,
      transitionType: this.state.transitionType,
      transitionDurationMs: this.state.transitionDurationMs,
      slide: this.state.slide,
      nextSlide: this.state.nextSlide,
      currentServiceId: this.state.currentServiceId,
      currentItemId: this.state.currentItemId,
      currentItemIndex: this.state.currentItemIndex,
      currentSlideIndex: this.state.currentSlideIndex,
      mediaPlaybackState: this.state.mediaPlaybackState,
      isLive: this.state.isLive,
      updatedAt: this.state.updatedAt
    };

    this.syncEngine.setLiveState(payload);
    this.syncEngine.broadcast(createLiveStateMessage(payload));
  }

  private broadcastPreload(payload: Record<string, unknown>): void {
    this.syncEngine.broadcast(
      {
        type: PRELOAD_MESSAGE_TYPE,
        payload
      },
      "display"
    );
  }
}

export const createLiveEngine = (dependencies: LiveEngineDependencies): LiveEngine => {
  return new LiveEngine(dependencies);
};
