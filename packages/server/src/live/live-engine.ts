import type { ThemeDefinition } from "@worship-presenter/core";
import { renderCustomSlide } from "@worship-presenter/plugin-custom-slides";
import type { ServiceStore, ServiceWithItems, ServiceItemRecord } from "../services/store";
import type { ThemeStore } from "../themes/store";
import type { CustomSlideSetRecord, CustomSlidesStore } from "../plugins/custom-slides-store";
import {
  createLiveStateMessage,
  type WebSocketSyncEngine
} from "../websocket/sync-engine";

const PRELOAD_MESSAGE_TYPE = "slide:preload";
const slideCountsByPluginType: Record<string, number> = {
  songs: 4,
  images: 1,
  media: 1
};

const defaultSlideCount = 3;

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

export interface LiveEngineDependencies {
  serviceStore: ServiceStore;
  themeStore: Pick<ThemeStore, "getThemeById" | "getDefaultTheme">;
  customSlidesStore: Pick<CustomSlidesStore, "getSlideSetById">;
  syncEngine: WebSocketSyncEngine;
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

const resolveSlideText = (slide: CustomSlideSetRecord["slides"][number] | undefined, title: string, index: number): string => {
  if (!slide) {
    return sanitizeText(`${title}\nSlide ${index + 1}`);
  }

  return sanitizeText(slide.text);
};

const parseCustomSlidesSetId = (contentId: string): string | null => {
  const direct = Number.parseInt(contentId, 10);

  if (Number.isInteger(direct) && direct > 0) {
    return String(direct);
  }

  const prefixed = Number.parseInt(contentId.replace(/^custom-slides:/, ""), 10);

  if (Number.isInteger(prefixed) && prefixed > 0) {
    return String(prefixed);
  }

  return null;
};

const resolveSlideCount = (item: ServiceItemRecord, customSet: CustomSlideSetRecord | null): number => {
  if (item.pluginType === "custom-slides") {
    return Math.max(1, customSet?.slides.length ?? 1);
  }

  const fromPlugin = slideCountsByPluginType[item.pluginType];

  if (typeof fromPlugin === "number" && Number.isInteger(fromPlugin) && fromPlugin > 0) {
    return fromPlugin;
  }

  return defaultSlideCount;
};

export class LiveEngine {
  private readonly serviceStore: LiveEngineDependencies["serviceStore"];
  private readonly themeStore: LiveEngineDependencies["themeStore"];
  private readonly customSlidesStore: LiveEngineDependencies["customSlidesStore"];
  private readonly syncEngine: WebSocketSyncEngine;

  private state: LiveEngineState = {
    state: "idle",
    isLive: false,
    isBlanked: false,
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
    this.customSlidesStore = dependencies.customSlidesStore;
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
    const currentItem = service.items[currentItemIndex]!;
    const currentCustomSlideSet = await this.getCustomSlideSet(currentItem);
    const currentSlideCount = resolveSlideCount(currentItem, currentCustomSlideSet);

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
    const previousItem = service.items[previousItemIndex]!;
    const previousCustomSlideSet = await this.getCustomSlideSet(previousItem);
    const previousItemSlideCount = resolveSlideCount(previousItem, previousCustomSlideSet);

    return this.applyPosition({
      service,
      itemIndex: previousItemIndex,
      slideIndex: Math.max(previousItemSlideCount - 1, 0),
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

  private async applyPosition(options: {
    service: ServiceWithItems;
    itemIndex: number;
    slideIndex: number;
    blanked: boolean;
    emitPreload: boolean;
  }): Promise<LiveEngineState> {
    const itemIndex = this.clampItemIndex(options.service, options.itemIndex);
    const item = options.service.items[itemIndex]!;
    const customSlideSet = await this.getCustomSlideSet(item);
    const slideCount = resolveSlideCount(item, customSlideSet);

    const slideIndex = Math.min(ensureNonNegativeInteger(options.slideIndex), Math.max(0, slideCount - 1));

    const slide = await this.createSlide(options.service, item, itemIndex, slideIndex, customSlideSet);
    const nextPosition = await this.resolveNextPosition(options.service, itemIndex, slideIndex, customSlideSet);
    const nextSlide =
      nextPosition === null
        ? null
        : await this.createSlide(
            options.service,
            options.service.items[nextPosition.itemIndex]!,
            nextPosition.itemIndex,
            nextPosition.slideIndex,
            nextPosition.customSlideSet
          );

    this.state = {
      state: "live",
      isLive: true,
      isBlanked: options.blanked,
      currentServiceId: options.service.id,
      currentItemId: item.id,
      currentItemIndex: itemIndex,
      currentSlideIndex: slideIndex,
      slide,
      nextSlide,
      updatedAt: new Date().toISOString()
    };

    this.broadcastLiveState();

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

  private async createSlide(
    service: ServiceWithItems,
    item: ServiceItemRecord,
    itemIndex: number,
    slideIndex: number,
    customSlideSet: CustomSlideSetRecord | null
  ): Promise<LiveSlide> {
    const theme = await this.resolveThemeForItem(item);
    const themeCss = buildThemeCss(theme);

    const baseLabel = formatPluginLabel(item.pluginType);
    const title = customSlideSet?.title ?? `${baseLabel} • ${item.contentId}`;
    const customSlide = customSlideSet?.slides[slideIndex];
    const text = resolveSlideText(customSlide, title, slideIndex);

    let html: string | undefined;

    if (item.pluginType === "custom-slides") {
      html = await renderCustomSlide(
        {
          id: `${service.id}:${item.id}:${slideIndex}`,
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
    }

    return {
      id: `${service.id}:${item.id}:${slideIndex}`,
      serviceId: service.id,
      serviceItemId: item.id,
      itemIndex,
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
    currentCustomSlideSet: CustomSlideSetRecord | null
  ): Promise<{ itemIndex: number; slideIndex: number; customSlideSet: CustomSlideSetRecord | null } | null> {
    const item = service.items[itemIndex];

    if (!item) {
      return null;
    }

    const slideCount = resolveSlideCount(item, currentCustomSlideSet);

    if (slideIndex + 1 < slideCount) {
      return {
        itemIndex,
        slideIndex: slideIndex + 1,
        customSlideSet: currentCustomSlideSet
      };
    }

    if (itemIndex + 1 >= service.items.length) {
      return null;
    }

    const nextItemIndex = itemIndex + 1;
    const nextItem = service.items[nextItemIndex]!;
    const nextCustomSlideSet = await this.getCustomSlideSet(nextItem);

    return {
      itemIndex: nextItemIndex,
      slideIndex: 0,
      customSlideSet: nextCustomSlideSet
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

  private async getCustomSlideSet(item: ServiceItemRecord): Promise<CustomSlideSetRecord | null> {
    if (item.pluginType !== "custom-slides") {
      return null;
    }

    const setId = parseCustomSlidesSetId(item.contentId);

    if (!setId) {
      return null;
    }

    return this.customSlidesStore.getSlideSetById(setId);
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
      currentServiceId: null,
      currentItemId: null,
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
      slide: this.state.slide,
      nextSlide: this.state.nextSlide,
      currentServiceId: this.state.currentServiceId,
      currentItemId: this.state.currentItemId,
      currentItemIndex: this.state.currentItemIndex,
      currentSlideIndex: this.state.currentSlideIndex,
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
