import { describe, expect, test } from "bun:test";
import { websocket } from "hono/bun";
import type { SyncMessage } from "@worship-presenter/core";
import { createApp } from "../src/app";

const waitForSocketMessage = <T extends SyncMessage["type"]>(
  ws: WebSocket,
  type: T,
  timeoutMs = 1_500
): Promise<SyncMessage<T>> => {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      ws.removeEventListener("message", onMessage);
      reject(new Error(`Timed out waiting for ${type}`));
    }, timeoutMs);

    const onMessage = (event: MessageEvent<string>) => {
      try {
        const message = JSON.parse(event.data) as SyncMessage;

        if (message.type !== type) {
          return;
        }

        clearTimeout(timeout);
        ws.removeEventListener("message", onMessage);
        resolve(message as SyncMessage<T>);
      } catch {
        // ignore malformed frames
      }
    };

    ws.addEventListener("message", onMessage);
  });
};

const parseStatePlayback = (message: SyncMessage<"live:state">): string | null => {
  const payload = message.payload as { mediaPlaybackState?: { playbackState?: unknown } };
  return typeof payload.mediaPlaybackState?.playbackState === "string" ? payload.mediaPlaybackState.playbackState : null;
};

describe("media transport websocket round-trip", () => {
  test("API media transport emits dedicated events alongside live:state updates to display clients", async () => {
    const { app } = createApp();

    const server = Bun.serve({
      port: 0,
      fetch: app.fetch,
      websocket
    });

    const display = new WebSocket(`ws://localhost:${server.port}/ws?type=display&clientId=display-media-roundtrip`);

    try {
      await waitForSocketMessage(display, "display:connect");
      await waitForSocketMessage(display, "live:state");

      const createServiceResponse = await fetch(`http://localhost:${server.port}/api/services`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Media Roundtrip Service" })
      });
      expect(createServiceResponse.status).toBe(201);

      const service = (await createServiceResponse.json()) as { id: string };

      const mediaForm = new FormData();
      mediaForm.set("file", new File([new Uint8Array([0x49, 0x44, 0x33])], "roundtrip.mp3", { type: "audio/mpeg" }));

      const uploadMediaResponse = await fetch(`http://localhost:${server.port}/api/plugins/media/upload`, {
        method: "POST",
        body: mediaForm
      });
      expect(uploadMediaResponse.status).toBe(201);

      const uploadedMedia = (await uploadMediaResponse.json()) as { id: string };

      const addMediaItemResponse = await fetch(`http://localhost:${server.port}/api/services/${service.id}/items`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pluginType: "media", contentId: uploadedMedia.id })
      });
      expect(addMediaItemResponse.status).toBe(201);

      const mediaItem = (await addMediaItemResponse.json()) as { id: string };

      const goLiveStatePromise = waitForSocketMessage(display, "live:state");

      const goLiveResponse = await fetch(`http://localhost:${server.port}/api/live/go`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ serviceId: service.id, itemId: mediaItem.id })
      });
      expect(goLiveResponse.status).toBe(200);

      const goLiveState = await goLiveStatePromise;
      expect(parseStatePlayback(goLiveState)).toBe("playing");

      const pauseStatePromise = waitForSocketMessage(display, "live:state");
      const pauseEventPromise = waitForSocketMessage(display, "live:media:pause");

      const pauseResponse = await fetch(`http://localhost:${server.port}/api/live/media/pause`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mediaId: `media:${uploadedMedia.id}` })
      });
      expect(pauseResponse.status).toBe(200);

      const pausedLiveState = await pauseStatePromise;
      expect(parseStatePlayback(pausedLiveState)).toBe("paused");

      const pauseEvent = await pauseEventPromise;
      expect((pauseEvent.payload as { playbackState?: string }).playbackState).toBe("paused");

      const stopStatePromise = waitForSocketMessage(display, "live:state");
      const stopEventPromise = waitForSocketMessage(display, "live:media:stop");

      const stopResponse = await fetch(`http://localhost:${server.port}/api/live/media/stop`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mediaId: `media:${uploadedMedia.id}` })
      });
      expect(stopResponse.status).toBe(200);

      const stoppedLiveState = await stopStatePromise;
      expect(parseStatePlayback(stoppedLiveState)).toBe("stopped");

      const stopEvent = await stopEventPromise;
      expect((stopEvent.payload as { playbackState?: string; mediaId?: string | null }).playbackState).toBe("stopped");
      expect((stopEvent.payload as { playbackState?: string; mediaId?: string | null }).mediaId).toBeNull();

      const playStatePromise = waitForSocketMessage(display, "live:state");
      const playEventPromise = waitForSocketMessage(display, "live:media:play");

      const playResponse = await fetch(`http://localhost:${server.port}/api/live/media/play`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mediaId: uploadedMedia.id })
      });
      expect(playResponse.status).toBe(200);

      const replayLiveState = await playStatePromise;
      expect(parseStatePlayback(replayLiveState)).toBe("playing");

      const playEvent = await playEventPromise;
      expect((playEvent.payload as { playbackState?: string; mediaId?: string | null }).playbackState).toBe("playing");
      expect((playEvent.payload as { playbackState?: string; mediaId?: string | null }).mediaId).toBe("1");
    } finally {
      display.close();
      server.stop(true);
    }
  });
});
