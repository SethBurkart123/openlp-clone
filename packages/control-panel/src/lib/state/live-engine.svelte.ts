import { TransitionType } from "@worship-presenter/core";
import type { ControlLiveState, ServiceItemSummary, ServiceSummary } from "$lib/types";
import { liveEndpoint, mediaPluginId, transitionSettingsEndpoint } from "$lib/utils/constants";
import { parseErrorMessage, readJsonSafely } from "$lib/utils/http";
import { parseIncomingState } from "$lib/utils/live-state";
import { normalizeMediaId } from "$lib/utils/media";

type FetchLike = typeof fetch;

export interface LiveEngineStateOptions {
  fetchFn?: FetchLike;
  setMessage?: (message: string | null) => void;
  getLiveState?: () => ControlLiveState;
  setLiveState?: (state: ControlLiveState) => void;
}

export interface LiveEngineState {
  transitionUpdating: boolean;
  mediaPlaybackUpdating: boolean;
  goLiveWithItem: (itemId: string, currentService: ServiceSummary | null) => Promise<void>;
  jumpToLiveItem: (itemId: string, currentService: ServiceSummary | null) => Promise<void>;
  handleGoLive: (currentService: ServiceSummary | null, serviceItems: ServiceItemSummary[], selectedServiceItemId: string | null) => void;
  handlePrevious: (liveState: ControlLiveState) => void;
  handleNext: (liveState: ControlLiveState) => void;
  handleBlank: (liveState: ControlLiveState) => void;
  handleMediaPlay: (liveState: ControlLiveState) => void;
  handleMediaPause: (liveState: ControlLiveState) => void;
  handleMediaStop: (liveState: ControlLiveState) => void;
  handleTransitionChange: (transitionType: TransitionType) => Promise<void>;
}

export const createLiveEngineState = (options: LiveEngineStateOptions = {}): LiveEngineState => {
  const fetchFn = options.fetchFn ?? fetch;
  const setMessage = options.setMessage ?? (() => undefined);
  const getLiveState = options.getLiveState ?? (() => ({ state: "idle", blanked: false } as ControlLiveState));
  const setLiveState = options.setLiveState ?? (() => undefined);

  let transitionUpdating = $state(false);
  let mediaPlaybackUpdating = $state(false);

  const callLiveAction = async (
    path: string,
    payload?: Record<string, unknown>
  ): Promise<ControlLiveState | null> => {
    const response = await fetchFn(`${liveEndpoint}${path}`, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json"
      },
      body: payload ? JSON.stringify(payload) : undefined
    });

    if (!response.ok) {
      let errorMessage = `Live API request failed (${response.status})`;

      try {
        const errorPayload = (await response.json()) as { error?: string };

        if (typeof errorPayload.error === "string" && errorPayload.error.trim().length > 0) {
          errorMessage = errorPayload.error;
        }
      } catch {
        // Ignore malformed error payloads.
      }

      throw new Error(errorMessage);
    }

    const raw = (await response.json()) as unknown;
    const parsed = parseIncomingState(raw);

    if (parsed) {
      setLiveState(parsed);
    }

    return parsed;
  };

  const goLiveWithItem = async (itemId: string, currentService: ServiceSummary | null) => {
    if (!currentService) {
      setMessage("Create a service first before going live.");
      return;
    }

    try {
      await callLiveAction("/go", {
        serviceId: currentService.id,
        itemId
      });

      setMessage("Live output updated.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not go live.");
    }
  };

  const jumpToLiveItem = async (itemId: string, currentService: ServiceSummary | null) => {
    if (!currentService) {
      return;
    }

    try {
      await callLiveAction("/goto", {
        serviceId: currentService.id,
        itemId
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not switch live item.");
    }
  };

  const handleGoLive = (currentService: ServiceSummary | null, serviceItems: ServiceItemSummary[], selectedServiceItemId: string | null) => {
    if (!currentService || serviceItems.length === 0) {
      setMessage("Add items to your service before going live.");
      return;
    }

    const targetItemId = selectedServiceItemId ?? serviceItems[0]?.id;

    if (!targetItemId) {
      setMessage("Select a service item before going live.");
      return;
    }

    void goLiveWithItem(targetItemId, currentService);
  };

  const handlePrevious = (liveState: ControlLiveState) => {
    if (!liveState.isLive && liveState.state !== "live") {
      setMessage("Go live before using navigation controls.");
      return;
    }

    void callLiveAction("/prev").catch((error) => {
      setMessage(error instanceof Error ? error.message : "Could not move to previous slide.");
    });
  };

  const handleNext = (liveState: ControlLiveState) => {
    if (!liveState.isLive && liveState.state !== "live") {
      setMessage("Go live before using navigation controls.");
      return;
    }

    void callLiveAction("/next").catch((error) => {
      setMessage(error instanceof Error ? error.message : "Could not move to next slide.");
    });
  };

  const handleBlank = (liveState: ControlLiveState) => {
    if (!liveState.isLive && liveState.state !== "live") {
      setMessage("Go live before toggling blank mode.");
      return;
    }

    void callLiveAction("/blank").catch((error) => {
      setMessage(error instanceof Error ? error.message : "Could not toggle blank output.");
    });
  };

  const callMediaPlaybackAction = async (
    action: "play" | "pause" | "stop",
    mediaId: string | null
  ): Promise<void> => {
    mediaPlaybackUpdating = true;

    try {
      const normalizedMediaId = normalizeMediaId(mediaId);

      const response = await fetchFn(`${liveEndpoint}/media/${action}`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify(normalizedMediaId ? { mediaId: normalizedMediaId } : {})
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to ${action} media (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = (await readJsonSafely(response)) as {
        state?: unknown;
      } | null;

      if (payload?.state) {
        const parsed = parseIncomingState(payload.state);

        if (parsed) {
          setLiveState(parsed);
        }
      }

      const message =
        action === "play"
          ? "Media playback started."
          : action === "pause"
            ? "Media playback paused."
            : "Media playback stopped.";

      setMessage(message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `Could not ${action} media playback.`);
    } finally {
      mediaPlaybackUpdating = false;
    }
  };

  const handleMediaPlay = (liveState: ControlLiveState) => {
    if (!liveState.isLive && liveState.state !== "live") {
      setMessage("Go live with a media item before pressing play.");
      return;
    }

    if (liveState.slide?.pluginType !== mediaPluginId) {
      setMessage("Play controls are only available when media is live.");
      return;
    }

    const mediaId =
      normalizeMediaId(
        typeof liveState.slide?.contentId === "string" ? liveState.slide.contentId : null
      ) ?? normalizeMediaId(liveState.mediaPlaybackState?.mediaId ?? null);

    if (!mediaId) {
      setMessage("No media item selected for playback.");
      return;
    }

    void callMediaPlaybackAction("play", mediaId);
  };

  const handleMediaPause = (liveState: ControlLiveState) => {
    if (!liveState.isLive && liveState.state !== "live") {
      setMessage("Go live with a media item before pressing pause.");
      return;
    }

    if (liveState.slide?.pluginType !== mediaPluginId) {
      setMessage("Pause controls are only available when media is live.");
      return;
    }

    const mediaId =
      normalizeMediaId(liveState.mediaPlaybackState?.mediaId ?? null) ??
      normalizeMediaId(
        typeof liveState.slide?.contentId === "string" ? liveState.slide.contentId : null
      );

    if (!mediaId) {
      setMessage("No media item selected for playback.");
      return;
    }

    void callMediaPlaybackAction("pause", mediaId);
  };

  const handleMediaStop = (liveState: ControlLiveState) => {
    if (!liveState.isLive && liveState.state !== "live") {
      setMessage("Go live with a media item before pressing stop.");
      return;
    }

    if (liveState.slide?.pluginType !== mediaPluginId) {
      setMessage("Stop controls are only available when media is live.");
      return;
    }

    void callMediaPlaybackAction("stop", null);
  };

  const handleTransitionChange = async (transitionType: TransitionType) => {
    if (transitionUpdating) {
      return;
    }

    transitionUpdating = true;

    try {
      const response = await fetchFn(transitionSettingsEndpoint, {
        method: "PUT",
        headers: {
          accept: "application/json",
          "content-type": "application/json"
        },
        body: JSON.stringify({ transitionType })
      });

      if (!response.ok) {
        const errorMessage = await parseErrorMessage(response, `Failed to update transition (${response.status})`);
        throw new Error(errorMessage);
      }

      const payload = (await readJsonSafely(response)) as {
        transitionType?: unknown;
        transitionDurationMs?: unknown;
      } | null;

      if (
        payload?.transitionType === TransitionType.Cut ||
        payload?.transitionType === TransitionType.Fade ||
        payload?.transitionType === TransitionType.SlideLeft ||
        payload?.transitionType === TransitionType.SlideRight
      ) {
        const currentLiveState = getLiveState();
        setLiveState({
          ...currentLiveState,
          transitionType: payload.transitionType,
          transitionDurationMs:
            typeof payload.transitionDurationMs === "number" && Number.isInteger(payload.transitionDurationMs)
              ? payload.transitionDurationMs
              : currentLiveState.transitionDurationMs
        });
      }

      setMessage(`Transition set to ${transitionType}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update transition.");
    } finally {
      transitionUpdating = false;
    }
  };

  return {
    get transitionUpdating() {
      return transitionUpdating;
    },
    get mediaPlaybackUpdating() {
      return mediaPlaybackUpdating;
    },
    goLiveWithItem,
    jumpToLiveItem,
    handleGoLive,
    handlePrevious,
    handleNext,
    handleBlank,
    handleMediaPlay,
    handleMediaPause,
    handleMediaStop,
    handleTransitionChange
  };
};
