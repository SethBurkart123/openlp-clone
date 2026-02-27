import { describe, expect, test } from "bun:test";
import type { Plugin } from "@worship-presenter/core";
import { createInMemoryServiceStore } from "../src/services/store";
import { createInMemoryThemeStore, createThemeEngine } from "../src/themes/store";
import { createInMemoryMediaStore } from "../src/plugins/media-store";
import { WebSocketSyncEngine, type SyncSocket } from "../src/websocket/sync-engine";
import { LiveEngine } from "../src/live/live-engine";
import { PluginManager } from "../src/plugin-manager";

class MockSocket implements SyncSocket {
  public readonly messages: string[] = [];
  public readonly raw = {
    subscribe() {
      // no-op
    },
    unsubscribe() {
      // no-op
    }
  };

  public send(data: string | ArrayBuffer | Uint8Array): void {
    if (typeof data === "string") {
      this.messages.push(data);
      return;
    }

    const payload = data instanceof Uint8Array ? data : new Uint8Array(data);
    this.messages.push(new TextDecoder().decode(payload));
  }

  public close(): void {
    // no-op
  }
}

const findLatestMessage = <TPayload = unknown>(socket: MockSocket, type: string): TPayload | null => {
  const match = [...socket.messages]
    .map((message) => JSON.parse(message) as { type: string; payload: unknown })
    .reverse()
    .find((message) => message.type === type);

  return (match?.payload as TPayload | undefined) ?? null;
};

describe("media live integration", () => {
  test("media resolver output renders video and audio slides and syncs playback state", async () => {
    const serviceStore = createInMemoryServiceStore();
    const themeStore = createInMemoryThemeStore();
    const mediaStore = createInMemoryMediaStore();

    await themeStore.ensureDefaultTheme();

    const video = await mediaStore.createMediaFile({
      filename: "Countdown.mp4",
      path: "/media/media/countdown.mp4",
      mimeType: "video/mp4",
      duration: 90
    });

    const audio = await mediaStore.createMediaFile({
      filename: "Underscore.mp3",
      path: "/media/media/underscore.mp3",
      mimeType: "audio/mpeg",
      duration: 220
    });

    const service = await serviceStore.createService({ name: "Media Service" });
    const firstItem = await serviceStore.addServiceItem(service.id, {
      pluginType: "media",
      contentId: video.id
    });

    const secondItem = await serviceStore.addServiceItem(service.id, {
      pluginType: "media",
      contentId: audio.id
    });

    if (!firstItem || !secondItem) {
      throw new Error("Expected media service items to be created");
    }

    const syncEngine = new WebSocketSyncEngine();
    const displaySocket = new MockSocket();
    syncEngine.handleOpen(displaySocket, { connectionType: "display" });

    const pluginManager = new PluginManager({
      db: {},
      themeEngine: createThemeEngine(themeStore)
    });

    const resolverPlugin: Plugin = {
      name: "media-resolver",
      version: "1.0.0",
      initialize(context) {
        context.registerSlideResolver("media", async (request) => {
          const media = await mediaStore.getMediaFileById(request.contentId);

          if (!media) {
            return [];
          }

          return [
            {
              id: `${request.serviceId}:${request.serviceItemId}:${media.id}`,
              title: media.filename,
              text: media.filename,
              content: {
                mediaId: media.id,
                filename: media.filename,
                path: media.path,
                mediaUrl: media.path,
                mimeType: media.mimeType,
                mediaType: media.mediaType,
                duration: media.duration
              }
            }
          ];
        });
      },
      destroy() {
        // no-op
      }
    };

    await pluginManager.registerPlugin(resolverPlugin);

    const liveEngine = new LiveEngine({
      serviceStore,
      themeStore,
      pluginManager,
      mediaStore,
      syncEngine
    });

    const videoState = await liveEngine.goLive({ serviceId: service.id, itemId: firstItem.id });
    expect(videoState.slide?.pluginType).toBe("media");
    expect(videoState.slide?.html).toContain("media-video");
    expect(videoState.mediaPlaybackState.mediaId).toBe(video.id);
    expect(videoState.mediaPlaybackState.playbackState).toBe("playing");

    const pausedState = await liveEngine.setMediaPlaybackState({
      mediaId: video.id,
      playbackState: "paused",
      updatedAt: new Date().toISOString()
    });

    expect(pausedState.mediaPlaybackState.playbackState).toBe("paused");
    expect(pausedState.slide?.html).toContain('data-playback-state="paused"');

    const audioState = await liveEngine.next();
    expect(audioState.currentItemId).toBe(secondItem.id);
    expect(audioState.slide?.html).toContain("media-audio");
    expect(audioState.mediaPlaybackState.mediaId).toBe(audio.id);

    const stoppedState = await liveEngine.setMediaPlaybackState({
      mediaId: null,
      playbackState: "stopped",
      updatedAt: new Date().toISOString()
    });

    expect(stoppedState.mediaPlaybackState.mediaId).toBeNull();
    expect(stoppedState.mediaPlaybackState.playbackState).toBe("stopped");

    const broadcastState = findLatestMessage<{
      mediaPlaybackState: { mediaId: string | null; playbackState: string };
      slide: { html?: string };
    }>(displaySocket, "live:state");

    expect(broadcastState?.mediaPlaybackState.playbackState).toBe("stopped");
    expect(broadcastState?.slide.html).toContain("media-audio");
  });
});
