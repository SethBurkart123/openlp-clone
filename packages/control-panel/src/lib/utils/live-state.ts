import { TransitionType } from "@worship-presenter/core";
import type { ControlLiveSlide, ControlLiveState, ControlMediaPlaybackState } from "$lib/types";

export const initialLiveState: ControlLiveState = {
  state: "idle",
  slide: null,
  blanked: false,
  transitionType: TransitionType.Fade,
  transitionDurationMs: 300,
  mediaPlaybackState: {
    mediaId: null,
    playbackState: "stopped",
    updatedAt: new Date(0).toISOString()
  }
};

const readStringOrNull = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const readIntegerOrFallback = (value: unknown, fallback: number): number => {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : fallback;
};

const parseMediaPlaybackState = (value: unknown): ControlMediaPlaybackState | undefined => {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }

  const record = value as Record<string, unknown>;
  const mediaId = typeof record.mediaId === "string" ? record.mediaId.trim() : record.mediaId === null ? null : null;
  const playbackState = record.playbackState;

  if (playbackState !== "playing" && playbackState !== "paused" && playbackState !== "stopped") {
    return undefined;
  }

  const updatedAt =
    typeof record.updatedAt === "string" && record.updatedAt.trim().length > 0
      ? record.updatedAt
      : new Date().toISOString();

  return {
    mediaId,
    playbackState,
    updatedAt
  };
};

const normalizeLiveSlide = (value: unknown): ControlLiveSlide | null => {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const slideRecord = value as Record<string, unknown>;

  return {
    ...slideRecord,
    ...(typeof slideRecord.id === "string" ? { id: slideRecord.id } : { id: undefined }),
    ...(typeof slideRecord.pluginType === "string" ? { pluginType: slideRecord.pluginType } : { pluginType: undefined }),
    ...(typeof slideRecord.contentId === "string" ? { contentId: slideRecord.contentId } : { contentId: undefined }),
    ...(typeof slideRecord.title === "string" ? { title: slideRecord.title } : { title: undefined }),
    ...(typeof slideRecord.text === "string" ? { text: slideRecord.text } : { text: undefined }),
    ...(Object.hasOwn(slideRecord, "content") ? { content: slideRecord.content } : {}),
    ...(typeof slideRecord.html === "string" ? { html: slideRecord.html } : { html: undefined })
  };
};

export const parseIncomingState = (payload: unknown): ControlLiveState | null => {
  if (typeof payload !== "object" || payload === null) {
    return null;
  }

  const candidate = payload as Record<string, unknown>;

  if (candidate.state !== "idle" && candidate.state !== "live") {
    return null;
  }

  if (typeof candidate.blanked !== "boolean") {
    return null;
  }

  return {
    state: candidate.state,
    slide: normalizeLiveSlide(Object.hasOwn(candidate, "slide") ? candidate.slide : null),
    blanked: candidate.blanked,
    isLive: typeof candidate.isLive === "boolean" ? candidate.isLive : candidate.state === "live",
    transitionType:
      candidate.transitionType === TransitionType.Cut ||
      candidate.transitionType === TransitionType.Fade ||
      candidate.transitionType === TransitionType.SlideLeft ||
      candidate.transitionType === TransitionType.SlideRight
        ? candidate.transitionType
        : TransitionType.Fade,
    transitionDurationMs: readIntegerOrFallback(candidate.transitionDurationMs, 300),
    currentServiceId: readStringOrNull(candidate.currentServiceId),
    currentItemId: readStringOrNull(candidate.currentItemId),
    currentItemIndex: readIntegerOrFallback(candidate.currentItemIndex, 0),
    currentSlideIndex: readIntegerOrFallback(candidate.currentSlideIndex, 0),
    mediaPlaybackState: parseMediaPlaybackState(candidate.mediaPlaybackState),
    updatedAt: readStringOrNull(candidate.updatedAt) ?? undefined
  };
};
