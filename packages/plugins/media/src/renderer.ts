import type { Slide, SlideRenderer, ThemeDefinition } from "@worship-presenter/core";

type PlaybackState = "playing" | "paused" | "stopped";
type MediaType = "video" | "audio";

const escapeHtml = (value: string): string => {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
};

const escapeCssUrl = (value: string): string => {
  return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
};

const readSlideContent = (slide: Slide): Record<string, unknown> => {
  if (typeof slide.content === "object" && slide.content !== null) {
    return slide.content as Record<string, unknown>;
  }

  return {};
};

const readString = (value: unknown): string => {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim();
};

const readMediaSource = (slide: Slide, content: Record<string, unknown>): string => {
  for (const key of ["mediaUrl", "path", "url", "src"]) {
    const value = readString(content[key]);

    if (value.length > 0) {
      return value;
    }
  }

  if (typeof slide.content === "string" && slide.content.trim().length > 0) {
    return slide.content.trim();
  }

  return "";
};

const inferMediaType = (content: Record<string, unknown>): MediaType | null => {
  const explicitType = readString(content.mediaType).toLowerCase();

  if (explicitType === "video" || explicitType.startsWith("video/")) {
    return "video";
  }

  if (explicitType === "audio" || explicitType.startsWith("audio/")) {
    return "audio";
  }

  const mimeType = readString(content.mimeType).toLowerCase();

  if (mimeType.startsWith("video/")) {
    return "video";
  }

  if (mimeType.startsWith("audio/")) {
    return "audio";
  }

  const src = readString(content.mediaUrl || content.path || content.url || content.src).toLowerCase();

  if (src.endsWith(".mp4") || src.endsWith(".webm") || src.endsWith(".mov") || src.endsWith(".m4v")) {
    return "video";
  }

  if (src.endsWith(".mp3") || src.endsWith(".wav") || src.endsWith(".m4a") || src.endsWith(".ogg")) {
    return "audio";
  }

  return null;
};

const readPlaybackState = (content: Record<string, unknown>): PlaybackState => {
  const value = readString(content.playbackState).toLowerCase();

  if (value === "paused") {
    return "paused";
  }

  if (value === "stopped") {
    return "stopped";
  }

  return "playing";
};

const readTitle = (slide: Slide, content: Record<string, unknown>): string => {
  for (const key of ["title", "filename", "name"]) {
    const value = readString(content[key]);

    if (value.length > 0) {
      return value;
    }
  }

  if (typeof slide.title === "string" && slide.title.trim().length > 0) {
    return slide.title.trim();
  }

  return "Media";
};

const buildBackdropCss = (theme: ThemeDefinition): string => {
  if (theme.backgroundType === "gradient" && theme.backgroundGradient && theme.backgroundGradient.colors.length >= 2) {
    if (theme.backgroundGradient.type === "radial") {
      return `background-image: radial-gradient(circle, ${theme.backgroundGradient.colors.join(", ")});`;
    }

    const angle = Number.isFinite(theme.backgroundGradient.angle) ? theme.backgroundGradient.angle : 180;
    return `background-image: linear-gradient(${angle}deg, ${theme.backgroundGradient.colors.join(", ")});`;
  }

  if (theme.backgroundType === "image" && theme.backgroundImage) {
    return `background-image: url("${escapeCssUrl(theme.backgroundImage)}"); background-position: center; background-repeat: no-repeat; background-size: cover;`;
  }

  return `background-color: ${theme.backgroundColor ?? "#000000"};`;
};

const createUnsupportedMarkup = (theme: ThemeDefinition): string => {
  return `<article class="media-surface" style="width:100%;height:100%;display:grid;place-items:center;${buildBackdropCss(theme)}"><p style="margin:0;color:${theme.fontColor};font-family:${theme.fontFamily};font-size:${Math.max(20, Math.floor(theme.fontSize * 0.55))}px;">Media unavailable</p></article>`;
};

const createVideoMarkup = (source: string, title: string, playbackState: PlaybackState, theme: ThemeDefinition): string => {
  const escapedSource = escapeCssUrl(source);
  const escapedTitle = escapeHtml(title);
  const autoplay = playbackState === "playing" ? " autoplay" : "";
  const overlay =
    playbackState === "playing"
      ? ""
      : `<div class=\"media-overlay\" style=\"position:absolute;inset:0;display:grid;place-items:center;background:rgba(2,6,23,0.45);color:${theme.fontColor};font-family:${theme.fontFamily};font-size:${Math.max(20, Math.floor(theme.fontSize * 0.46))}px;font-weight:600;letter-spacing:0.03em;\">${playbackState === "paused" ? "Paused" : "Stopped"}</div>`;

  return `<article class="media-surface media-video" data-media-type="video" data-playback-state="${playbackState}" style="position:relative;width:100%;height:100%;overflow:hidden;${buildBackdropCss(theme)}"><video class="media-video-element" src="${escapedSource}"${autoplay} playsinline preload="auto" style="width:100%;height:100%;object-fit:cover;display:block;" aria-label="${escapedTitle}"></video>${overlay}</article>`;
};

const createAudioMarkup = (source: string, title: string, playbackState: PlaybackState, theme: ThemeDefinition): string => {
  const escapedSource = escapeCssUrl(source);
  const escapedTitle = escapeHtml(title);
  const autoplay = playbackState === "playing" ? " autoplay" : "";

  return `<article class="media-surface media-audio" data-media-type="audio" data-playback-state="${playbackState}" style="position:relative;width:100%;height:100%;display:grid;place-items:center;padding:4rem;${buildBackdropCss(theme)}"><div style="text-align:center;max-width:min(75vw,960px);"><p style="margin:0 0 0.9rem;color:${theme.fontColor};font-family:${theme.fontFamily};font-size:${Math.max(26, Math.floor(theme.fontSize * 0.72))}px;font-weight:700;letter-spacing:0.01em;">Now Playing</p><p style="margin:0;color:${theme.fontColor};font-family:${theme.fontFamily};font-size:${Math.max(20, Math.floor(theme.fontSize * 0.56))}px;opacity:0.95;">${escapedTitle}</p><p style="margin:1.1rem 0 0;color:${theme.fontColor};font-family:${theme.fontFamily};font-size:${Math.max(16, Math.floor(theme.fontSize * 0.42))}px;opacity:0.8;text-transform:uppercase;letter-spacing:0.08em;">${playbackState}</p></div><audio class="media-audio-element" src="${escapedSource}"${autoplay} preload="auto" aria-label="${escapedTitle}"></audio></article>`;
};

export const renderMediaSlide: SlideRenderer = async (slide, theme) => {
  const content = readSlideContent(slide);
  const source = readMediaSource(slide, content);

  if (source.length === 0) {
    return createUnsupportedMarkup(theme);
  }

  const mediaType = inferMediaType(content);

  if (!mediaType) {
    return createUnsupportedMarkup(theme);
  }

  const playbackState = readPlaybackState(content);
  const title = readTitle(slide, content);

  if (mediaType === "video") {
    return createVideoMarkup(source, title, playbackState, theme);
  }

  return createAudioMarkup(source, title, playbackState, theme);
};
