import { describe, expect, test } from "bun:test";
import type { Plugin } from "@worship-presenter/core";
import { createInMemoryServiceStore } from "../src/services/store";
import { createInMemoryThemeStore, createThemeEngine } from "../src/themes/store";
import { createInMemorySongsStore } from "../src/plugins/songs-store";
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

describe("songs live integration", () => {
  test("go live + next/prev navigates song sections and emits song html", async () => {
    const serviceStore = createInMemoryServiceStore();
    const themeStore = createInMemoryThemeStore();
    const songsStore = createInMemorySongsStore();

    await themeStore.ensureDefaultTheme();

    const createdSong = await songsStore.createSong({
      title: "Amazing Grace",
      author: "John Newton",
      key: "G",
      sections: [
        { type: "verse", label: "Verse 1", lyrics: "Amazing grace" },
        { type: "chorus", label: "Chorus", lyrics: "My chains are gone" },
        { type: "verse", label: "Verse 2", lyrics: "T'was grace" }
      ]
    });

    const service = await serviceStore.createService({ name: "Sunday" });
    const serviceItem = await serviceStore.addServiceItem(service.id, {
      pluginType: "songs",
      contentId: createdSong.id
    });

    if (!serviceItem) {
      throw new Error("Expected service item to be created");
    }

    const syncEngine = new WebSocketSyncEngine();
    const displaySocket = new MockSocket();
    syncEngine.handleOpen(displaySocket, { connectionType: "display" });

    const pluginManager = new PluginManager({
      db: {},
      themeEngine: createThemeEngine(themeStore)
    });

    const resolverPlugin: Plugin = {
      name: "songs-resolver",
      version: "1.0.0",
      initialize(context) {
        context.registerSlideResolver("songs", async (request) => {
          const song = await songsStore.getSongById(request.contentId);

          if (!song) {
            return [];
          }

          return song.sections
            .slice()
            .sort((left, right) => left.order - right.order)
            .map((section) => ({
              id: `${song.id}:${section.id}`,
              title: song.title,
              text: section.lyrics,
              content: {
                songTitle: song.title,
                sectionLabel: section.label,
                sectionType: section.type,
                lyrics: section.lyrics
              }
            }));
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
      syncEngine
    });

    const state0 = await liveEngine.goLive({ serviceId: service.id, itemId: serviceItem.id });
    expect(state0.currentSlideIndex).toBe(0);
    expect(state0.slide?.text).toBe("Amazing grace");
    expect(state0.slide?.html).toContain("Verse 1");

    const state1 = await liveEngine.next();
    expect(state1.currentSlideIndex).toBe(1);
    expect(state1.slide?.text).toBe("My chains are gone");
    expect(state1.slide?.html).toContain("Chorus");

    const state2 = await liveEngine.prev();
    expect(state2.currentSlideIndex).toBe(0);
    expect(state2.slide?.text).toBe("Amazing grace");

    const broadcastState = findLatestMessage<{
      state: string;
      currentSlideIndex: number;
      slide: { text: string; html?: string };
    }>(displaySocket, "live:state");

    expect(broadcastState?.state).toBe("live");
    expect(broadcastState?.currentSlideIndex).toBe(0);
    expect(broadcastState?.slide.text).toBe("Amazing grace");
    expect(broadcastState?.slide.html).toContain("song-surface");
  });
});
