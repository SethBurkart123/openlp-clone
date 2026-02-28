import type {
  ResolvedSlide,
  SlideResolverRequest,
  ThemeDefinition
} from "@worship-presenter/core";
import { renderCustomSlide } from "@worship-presenter/plugin-custom-slides";
import { renderSongSlide } from "@worship-presenter/plugin-songs";
import { renderImageSlide } from "@worship-presenter/plugin-images";
import { renderMediaSlide } from "@worship-presenter/plugin-media";
import type { PluginManager } from "../plugin-manager";
import type { ServiceStore, ServiceItemRecord, ServiceWithItems } from "./store";
import type { ThemeStore } from "../themes/store";
import type { CustomSlidesStore } from "../plugins/custom-slides-store";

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
        declarations.push(`background-image: linear-gradient(${angle}deg, ${theme.backgroundGradient.colors.join(", ")});`);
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

const formatPluginLabel = (pluginType: string): string => {
  return pluginType
    .split(/[-_\s]+/)
    .filter((segment) => segment.length > 0)
    .map((segment) => segment[0]?.toUpperCase() + segment.slice(1))
    .join(" ");
};

const sanitizeText = (value: string): string => {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : "Untitled Slide";
};

const readResolvedTitle = (resolved: ResolvedSlide, item: ServiceItemRecord): string => {
  const fromTitle = typeof resolved.title === "string" ? resolved.title.trim() : "";
  if (fromTitle.length > 0) return fromTitle;

  const content = resolved.content;
  if (typeof content === "object" && content !== null && typeof (content as { title?: unknown }).title === "string") {
    const contentTitle = (content as { title: string }).title.trim();
    if (contentTitle.length > 0) return contentTitle;
  }

  return `${formatPluginLabel(item.pluginType)} • ${item.contentId}`;
};

const readResolvedText = (resolved: ResolvedSlide, fallbackTitle: string): string => {
  const fromText = typeof resolved.text === "string" ? resolved.text.trim() : "";
  if (fromText.length > 0) return fromText;

  const content = resolved.content;
  if (typeof content === "object" && content !== null) {
    const contentRecord = content as Record<string, unknown>;
    for (const key of ["text", "lyrics", "body", "title"]) {
      const candidate = contentRecord[key];
      if (typeof candidate === "string" && candidate.trim().length > 0) return candidate.trim();
    }
  }

  return sanitizeText(fallbackTitle);
};

const parseCustomSlidesSetId = (contentId: string): string | null => {
  if (/^[0-9]+$/.test(contentId)) return contentId;
  const prefixed = contentId.match(/^custom-slides:(\d+)$/);
  return prefixed?.[1] ?? null;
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
            content: { title: slideSet.title, text: slide.text }
          }));
      }
    }
  }

  const baseLabel = formatPluginLabel(item.pluginType);
  return [{
    id: `${item.serviceId}:${item.id}:0`,
    title: `${baseLabel} • ${item.contentId}`,
    text: `${baseLabel} • ${item.contentId}`,
    content: { title: `${baseLabel} • ${item.contentId}`, text: `${baseLabel} • ${item.contentId}` }
  }];
};

const collectAssetUrls = (slide: Record<string, unknown>): string[] => {
  const urls: string[] = [];

  const check = (record: Record<string, unknown>) => {
    for (const key of ["backgroundImage", "imageUrl", "mediaUrl", "path", "url", "src"]) {
      const value = record[key];
      if (typeof value === "string" && value.trim().length > 0) urls.push(value.trim());
    }
  };

  check(slide);
  if (typeof slide.theme === "object" && slide.theme !== null) check(slide.theme as Record<string, unknown>);
  if (typeof slide.content === "object" && slide.content !== null) check(slide.content as Record<string, unknown>);

  return [...new Set(urls)];
};

export interface PreloadSlide {
  slideIndex: number;
  id: string;
  title: string;
  text: string;
  pluginType: string;
  contentId: string;
  html: string | undefined;
  themeCss: string;
  theme: ThemeDefinition;
  content: { title: string; text: string; html: string | undefined };
  assetUrls: string[];
}

export interface PreloadItem {
  itemId: string;
  itemIndex: number;
  pluginType: string;
  slides: PreloadSlide[];
}

export interface PreloadManifest {
  serviceId: string;
  items: PreloadItem[];
}

export interface PreloadDependencies {
  serviceStore: ServiceStore;
  themeStore: Pick<ThemeStore, "getThemeById" | "getDefaultTheme">;
  pluginManager: Pick<PluginManager, "resolveSlides">;
  customSlidesStore?: Pick<CustomSlidesStore, "getSlideSetById"> | undefined;
}

const resolveThemeForItem = async (
  item: ServiceItemRecord,
  themeStore: PreloadDependencies["themeStore"]
): Promise<ThemeDefinition> => {
  if (item.themeId) {
    const explicit = await themeStore.getThemeById(item.themeId);
    if (explicit) return explicit;
  }
  return themeStore.getDefaultTheme();
};

const renderSlideHtml = async (
  item: ServiceItemRecord,
  slideId: string,
  title: string,
  text: string,
  resolved: ResolvedSlide,
  theme: ThemeDefinition
): Promise<string | undefined> => {
  const sectionContent = typeof resolved.content === "object" && resolved.content !== null
    ? (resolved.content as Record<string, unknown>)
    : {};

  if (item.pluginType === "custom-slides") {
    return renderCustomSlide(
      { id: slideId, pluginType: item.pluginType, title, content: { title, text }, ...(item.themeId ? { themeId: item.themeId } : {}) },
      theme
    );
  }

  if (item.pluginType === "songs") {
    return renderSongSlide(
      {
        id: slideId, pluginType: item.pluginType, title,
        content: {
          title, text,
          songTitle: typeof sectionContent.songTitle === "string" ? sectionContent.songTitle : title,
          sectionLabel: typeof sectionContent.sectionLabel === "string" ? sectionContent.sectionLabel : "",
          sectionType: typeof sectionContent.sectionType === "string" ? sectionContent.sectionType : "verse",
          lyrics: typeof sectionContent.lyrics === "string" ? sectionContent.lyrics : text
        },
        ...(item.themeId ? { themeId: item.themeId } : {})
      },
      theme
    );
  }

  if (item.pluginType === "images") {
    return renderImageSlide(
      {
        id: slideId, pluginType: item.pluginType, title,
        content: {
          title, text,
          imageId: typeof sectionContent.imageId === "string" ? sectionContent.imageId : null,
          groupId: typeof sectionContent.groupId === "string" ? sectionContent.groupId : null,
          filename: typeof sectionContent.filename === "string" ? sectionContent.filename : title,
          path: typeof sectionContent.path === "string" ? sectionContent.path : "",
          imageUrl: typeof sectionContent.imageUrl === "string" ? sectionContent.imageUrl : (typeof sectionContent.path === "string" ? sectionContent.path : ""),
          caption: typeof sectionContent.caption === "string" ? sectionContent.caption : title
        },
        ...(item.themeId ? { themeId: item.themeId } : {})
      },
      theme
    );
  }

  if (item.pluginType === "media") {
    return renderMediaSlide(
      {
        id: slideId, pluginType: item.pluginType, title,
        content: {
          title, text,
          mediaId: typeof sectionContent.mediaId === "string" ? sectionContent.mediaId : item.contentId,
          filename: typeof sectionContent.filename === "string" ? sectionContent.filename : title,
          path: typeof sectionContent.path === "string" ? sectionContent.path : "",
          mediaUrl: typeof sectionContent.mediaUrl === "string" ? sectionContent.mediaUrl : (typeof sectionContent.path === "string" ? sectionContent.path : ""),
          mimeType: typeof sectionContent.mimeType === "string" ? sectionContent.mimeType : "",
          mediaType: typeof sectionContent.mediaType === "string" ? sectionContent.mediaType : "",
          duration: typeof sectionContent.duration === "number" ? sectionContent.duration : null,
          playbackState: "stopped"
        },
        ...(item.themeId ? { themeId: item.themeId } : {})
      },
      theme
    );
  }

  return undefined;
};

export const buildPreloadManifest = async (
  service: ServiceWithItems,
  deps: PreloadDependencies
): Promise<PreloadManifest> => {
  const items: PreloadItem[] = [];

  for (let itemIndex = 0; itemIndex < service.items.length; itemIndex++) {
    const item = service.items[itemIndex]!;
    const theme = await resolveThemeForItem(item, deps.themeStore);
    const themeCss = buildThemeCss(theme);

    const request: SlideResolverRequest = {
      serviceId: service.id,
      serviceItemId: item.id,
      pluginType: item.pluginType,
      contentId: item.contentId,
      ...(item.themeId ? { themeId: item.themeId } : {})
    };

    const resolved = await deps.pluginManager.resolveSlides(request);
    const normalized = Array.isArray(resolved) ? resolved : [];
    const slides = normalized.length > 0 ? normalized : await createFallbackSlides(item, deps.customSlidesStore);

    const preloadSlides: PreloadSlide[] = [];

    for (let slideIndex = 0; slideIndex < slides.length; slideIndex++) {
      const resolved = slides[slideIndex]!;
      const title = sanitizeText(readResolvedTitle(resolved, item));
      const text = sanitizeText(readResolvedText(resolved, title));
      const slideId =
        typeof resolved.id === "string" && resolved.id.trim().length > 0
          ? resolved.id.trim()
          : `${service.id}:${item.id}:${slideIndex}`;

      const html = await renderSlideHtml(item, slideId, title, text, resolved, theme);

      const slideRecord: Record<string, unknown> = {
        id: slideId,
        pluginType: item.pluginType,
        title,
        text,
        theme,
        themeCss,
        content: { title, text, ...(html ? { html } : {}) },
        ...(html ? { html } : {})
      };

      preloadSlides.push({
        slideIndex,
        id: slideId,
        title,
        text,
        pluginType: item.pluginType,
        contentId: item.contentId,
        html,
        themeCss,
        theme,
        content: { title, text, html },
        assetUrls: collectAssetUrls(slideRecord)
      });
    }

    items.push({
      itemId: item.id,
      itemIndex,
      pluginType: item.pluginType,
      slides: preloadSlides
    });
  }

  return { serviceId: service.id, items };
};
