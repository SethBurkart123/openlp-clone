import { render, screen, waitFor, fireEvent } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { SyncMessage } from "@worship-presenter/core";
import { onboardingCompletionStorageKey } from "$lib/state/onboarding.svelte";
import Page from "../routes/+page.svelte";

class MockWebSocket {
  public static readonly OPEN = 1;
  public static readonly CLOSED = 3;
  public static instances: MockWebSocket[] = [];

  public readonly url: string;
  public readyState = 0;
  private readonly listeners = new Map<string, Array<(event: Event | MessageEvent<string>) => void>>();

  public constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);

    queueMicrotask(() => {
      this.readyState = MockWebSocket.OPEN;
      this.dispatch("open", new Event("open"));
    });
  }

  public addEventListener(type: string, handler: (event: Event | MessageEvent<string>) => void): void {
    const handlers = this.listeners.get(type) ?? [];
    handlers.push(handler);
    this.listeners.set(type, handlers);
  }

  public removeEventListener(type: string, handler: (event: Event | MessageEvent<string>) => void): void {
    const handlers = this.listeners.get(type) ?? [];
    this.listeners.set(
      type,
      handlers.filter((candidate) => candidate !== handler)
    );
  }

  public close(): void {
    this.readyState = MockWebSocket.CLOSED;
    this.dispatch("close", new Event("close"));
  }

  public emitMessage(payload: SyncMessage): void {
    this.dispatch("message", {
      data: JSON.stringify(payload)
    } as MessageEvent<string>);
  }

  private dispatch(type: string, event: Event | MessageEvent<string>): void {
    for (const handler of this.listeners.get(type) ?? []) {
      handler(event);
    }
  }
}

describe("control-panel shell page", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let customSlideSets: Array<{ id: string; title: string; slideCount: number; createdAt: string; updatedAt: string }>;
  let themesList: Array<{ id: string; name: string }>;
  let preserveCustomSlideSetOnDelete = false;
  let failCustomSlidesRefreshAfterDelete = false;
  let customSlidesListRequestCount = 0;
  let savedServiceFiles: Array<{ fileName: string; serviceName: string; savedAt: string; itemCount: number }> = [];
  let savedServicePreviewByFile: Record<string, unknown> = {};
  let songsByQuery: Record<string, Array<{ id: string; title: string; sectionCount: number }>> = {};
  let songResponseDelayByQueryMs: Record<string, number> = {};
  let failImagesRefreshAfterUpload = false;
  let imagesListRequestCount = 0;
  let addServiceItemRequests: Array<{ pluginType: string; contentId: string }> = [];
  let imagesPayload: {
    images: Array<{ id: string; filename: string; path: string; groupId: string | null; groupName: string | null; createdAt: string }>;
    groups: Array<{ id: string; name: string; createdAt: string }>;
  } = {
    images: [],
    groups: []
  };
  let mediaPayload: {
    media: Array<{
      id: string;
      filename: string;
      path: string;
      mimeType: string;
      mediaType: "video" | "audio";
      duration: number | null;
      createdAt: string;
    }>;
  } = {
    media: []
  };
  let screensPayload: {
    screens: Array<{
      screenId: string;
      screenName: string;
      assignedTemplate: string;
      connectionStatus: "online" | "offline";
      clientId: string | null;
    }>;
  } = {
    screens: []
  };

  beforeEach(() => {
    MockWebSocket.instances = [];
    window.localStorage.clear();

    customSlideSets = [];
    themesList = [{ id: "1", name: "Default Theme" }];
    preserveCustomSlideSetOnDelete = false;
    failCustomSlidesRefreshAfterDelete = false;
    customSlidesListRequestCount = 0;
    savedServiceFiles = [];
    savedServicePreviewByFile = {};
    songsByQuery = {};
    songResponseDelayByQueryMs = {};
    failImagesRefreshAfterUpload = false;
    imagesListRequestCount = 0;
    addServiceItemRequests = [];
    imagesPayload = {
      images: [],
      groups: []
    };
    mediaPayload = {
      media: []
    };
    screensPayload = {
      screens: []
    };

    fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const url = String(input);

      if (url.endsWith("/api/plugins") && method === "GET") {
        return new Response(
          JSON.stringify({
            plugins: [
              {
                id: "custom-slides",
                name: "custom-slides",
                version: "0.1.0",
                label: "Custom Slides",
                description: "Create text slides"
              },
              {
                id: "images",
                name: "images",
                version: "0.1.0",
                label: "Images",
                description: "Upload images"
              },
              {
                id: "media",
                name: "media",
                version: "0.1.0",
                label: "Media",
                description: "Upload video and audio"
              }
            ]
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/services") && method === "POST") {
        return new Response(
          JSON.stringify({
            id: "1",
            name: "Service Test",
            createdAt: new Date(2026, 0, 1).toISOString(),
            updatedAt: new Date(2026, 0, 1).toISOString()
          }),
          {
            status: 201,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/services/saved") && method === "GET") {
        return new Response(
          JSON.stringify({
            files: savedServiceFiles
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/services/load") && method === "POST") {
        const bodyText = typeof init?.body === "string" ? init.body : "{}";
        const body = JSON.parse(bodyText) as { fileName?: string; dryRun?: boolean };
        const fileName = body.fileName ?? "";
        const preview = savedServicePreviewByFile[fileName];

        if (!preview) {
          return new Response(JSON.stringify({ error: "File not found" }), {
            status: 404,
            headers: { "content-type": "application/json" }
          });
        }

        if (body.dryRun) {
          return new Response(
            JSON.stringify({
              fileName,
              preview,
              dryRun: true
            }),
            {
              status: 200,
              headers: { "content-type": "application/json" }
            }
          );
        }

        return new Response(
          JSON.stringify({
            fileName,
            preview,
            service: {
              id: "2",
              name: (preview as { serviceName: string }).serviceName,
              createdAt: new Date(2026, 0, 2).toISOString(),
              updatedAt: new Date(2026, 0, 2).toISOString()
            }
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/services/1/save") && method === "POST") {
        return new Response(
          JSON.stringify({
            fileName: "service-test-20260201-090000.json",
            warningCount: 0,
            preview: {
              fileName: "service-test-20260201-090000.json",
              serviceName: "Service Test",
              savedAt: new Date(2026, 1, 1, 9, 0, 0).toISOString(),
              itemCount: 0,
              warningCount: 0,
              items: []
            }
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/services/1/items") && method === "POST") {
        const bodyText = typeof init?.body === "string" ? init.body : "{}";
        const body = JSON.parse(bodyText) as { pluginType?: string; contentId?: string };
        addServiceItemRequests.push({
          pluginType: body.pluginType ?? "",
          contentId: body.contentId ?? ""
        });

        return new Response(
          JSON.stringify({
            id: `item-${addServiceItemRequests.length}`,
            serviceId: "1",
            pluginType: body.pluginType ?? "",
            contentId: body.contentId ?? "",
            order: addServiceItemRequests.length - 1,
            themeId: null
          }),
          {
            status: 201,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/plugins/custom-slides") && method === "GET") {
        customSlidesListRequestCount += 1;

        if (failCustomSlidesRefreshAfterDelete && customSlidesListRequestCount > 1) {
          return new Response(JSON.stringify({ error: "Refresh failed" }), {
            status: 500,
            headers: { "content-type": "application/json" }
          });
        }

        return new Response(
          JSON.stringify({
            slideSets: customSlideSets
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.startsWith("/api/plugins/songs") && method === "GET") {
        const parsedUrl = new URL(url, "http://localhost");
        const query = parsedUrl.searchParams.get("q") ?? "";
        const delayMs = songResponseDelayByQueryMs[query] ?? 0;

        if (delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }

        return new Response(
          JSON.stringify({
            songs: songsByQuery[query] ?? []
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/plugins/images") && method === "GET") {
        imagesListRequestCount += 1;

        if (failImagesRefreshAfterUpload && imagesListRequestCount > 1) {
          return new Response(JSON.stringify({ error: "Refresh failed" }), {
            status: 500,
            headers: { "content-type": "application/json" }
          });
        }

        return new Response(
          JSON.stringify(imagesPayload),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/plugins/media") && method === "GET") {
        return new Response(
          JSON.stringify(mediaPayload),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/plugins/images/upload") && method === "POST") {
        const createdAt = new Date(2026, 0, 3).toISOString();
        const next = {
          id: `img-${imagesPayload.images.length + 1}`,
          filename: `Uploaded ${imagesPayload.images.length + 1}.png`,
          path: `/media/images/uploaded-${imagesPayload.images.length + 1}.png`,
          groupId: null,
          groupName: null,
          createdAt
        };

        imagesPayload = {
          ...imagesPayload,
          images: [next, ...imagesPayload.images]
        };

        return new Response(JSON.stringify(next), {
          status: 201,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.endsWith("/api/plugins/media/upload") && method === "POST") {
        const createdAt = new Date(2026, 0, 3).toISOString();
        const next = {
          id: `media-${mediaPayload.media.length + 1}`,
          filename: `Uploaded ${mediaPayload.media.length + 1}.mp4`,
          path: `/media/media/uploaded-${mediaPayload.media.length + 1}.mp4`,
          mimeType: "video/mp4",
          mediaType: "video" as const,
          duration: null,
          createdAt
        };

        mediaPayload = {
          ...mediaPayload,
          media: [next, ...mediaPayload.media]
        };

        return new Response(JSON.stringify(next), {
          status: 201,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.endsWith("/api/plugins/images/groups") && method === "POST") {
        const createdAt = new Date(2026, 0, 3).toISOString();
        const next = {
          id: `${imagesPayload.groups.length + 1}`,
          name: `Group ${imagesPayload.groups.length + 1}`,
          createdAt
        };

        imagesPayload = {
          ...imagesPayload,
          groups: [...imagesPayload.groups, next]
        };

        return new Response(JSON.stringify(next), {
          status: 201,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.includes("/api/plugins/images/") && url.endsWith("/group") && method === "PUT") {
        const imageId = url.split("/")[4] ?? "";
        const bodyText = typeof init?.body === "string" ? init.body : "{}";
        const body = JSON.parse(bodyText) as { groupId: string | null };
        const assignedGroup = body.groupId ? imagesPayload.groups.find((group) => group.id === body.groupId) ?? null : null;

        imagesPayload = {
          ...imagesPayload,
          images: imagesPayload.images.map((image) =>
            image.id === imageId
              ? {
                  ...image,
                  groupId: body.groupId,
                  groupName: assignedGroup?.name ?? null
                }
              : image
          )
        };

        const updated = imagesPayload.images.find((image) => image.id === imageId) ?? null;

        if (!updated) {
          return new Response(JSON.stringify({ error: "Image not found" }), {
            status: 404,
            headers: { "content-type": "application/json" }
          });
        }

        return new Response(JSON.stringify(updated), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.includes("/api/plugins/images/") && method === "DELETE") {
        const imageId = url.split("/").at(-1) ?? "";
        imagesPayload = {
          ...imagesPayload,
          images: imagesPayload.images.filter((image) => image.id !== imageId)
        };

        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.includes("/api/plugins/media/") && method === "DELETE") {
        const mediaId = url.split("/").at(-1) ?? "";
        mediaPayload = {
          ...mediaPayload,
          media: mediaPayload.media.filter((media) => media.id !== mediaId)
        };

        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.includes("/api/plugins/custom-slides/") && method === "DELETE") {
        const slideSetId = url.split("/").at(-1) ?? "";

        if (!preserveCustomSlideSetOnDelete) {
          customSlideSets = customSlideSets.filter((slideSet) => slideSet.id !== slideSetId);
        }

        return new Response(null, {
          status: 204
        });
      }

      if (url.endsWith("/api/live/media/play") && method === "POST") {
        return new Response(
          JSON.stringify({
            ok: true,
            state: {
              state: "live",
              blanked: false,
              isLive: true,
              transitionType: "fade",
              transitionDurationMs: 300,
              currentServiceId: "1",
              currentItemId: "item-media-1",
              currentItemIndex: 0,
              currentSlideIndex: 0,
              mediaPlaybackState: {
                mediaId: "1",
                playbackState: "playing",
                updatedAt: new Date(2026, 0, 3).toISOString()
              },
              slide: {
                id: "slide-media-1",
                pluginType: "media",
                contentId: "1",
                text: "Uploaded 1.mp4"
              }
            }
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/live/media/pause") && method === "POST") {
        return new Response(
          JSON.stringify({
            ok: true,
            state: {
              state: "live",
              blanked: false,
              isLive: true,
              transitionType: "fade",
              transitionDurationMs: 300,
              currentServiceId: "1",
              currentItemId: "item-media-1",
              currentItemIndex: 0,
              currentSlideIndex: 0,
              mediaPlaybackState: {
                mediaId: "1",
                playbackState: "paused",
                updatedAt: new Date(2026, 0, 3).toISOString()
              },
              slide: {
                id: "slide-media-1",
                pluginType: "media",
                contentId: "1",
                text: "Uploaded 1.mp4"
              }
            }
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/live/media/stop") && method === "POST") {
        return new Response(
          JSON.stringify({
            ok: true,
            state: {
              state: "live",
              blanked: false,
              isLive: true,
              transitionType: "fade",
              transitionDurationMs: 300,
              currentServiceId: "1",
              currentItemId: "item-media-1",
              currentItemIndex: 0,
              currentSlideIndex: 0,
              mediaPlaybackState: {
                mediaId: null,
                playbackState: "stopped",
                updatedAt: new Date(2026, 0, 3).toISOString()
              },
              slide: {
                id: "slide-media-1",
                pluginType: "media",
                contentId: "1",
                text: "Uploaded 1.mp4"
              }
            }
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/themes") && method === "GET") {
        return new Response(
          JSON.stringify({
            themes: themesList
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/view-templates") && method === "GET") {
        return new Response(
          JSON.stringify({
            templates: [
              {
                id: "main-projector",
                name: "Main Projector",
                description: "Theme background, text, and plugin media",
                previewHtml:
                  '<div style="width:100%;height:100%;display:grid;place-items:center;background:linear-gradient(145deg,#1e293b,#0f172a);color:#fff;"><strong style="font-size:0.75rem">Main</strong></div>'
              },
              {
                id: "stage-monitor",
                name: "Stage Monitor",
                description: "Current text with next preview",
                previewHtml:
                  '<div style="width:100%;height:100%;display:grid;grid-template-rows:auto 1fr auto;padding:.3rem;background:#020617;color:#dbeafe;"><small>Verse</small><div style="display:grid;place-items:center">Current</div><small>Next</small></div>'
              },
              {
                id: "lyrics-only",
                name: "Lyrics Only",
                description: "Text only",
                previewHtml:
                  '<div style="width:100%;height:100%;display:grid;place-items:center;background:#000;color:#fff;"><strong style="font-size:0.75rem">Lyrics</strong></div>'
              }
            ]
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/screens") && method === "GET") {
        return new Response(JSON.stringify(screensPayload), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.includes("/api/screens/") && url.endsWith("/template") && method === "PUT") {
        const screenId = url.split("/")[3] ?? "";
        const bodyText = typeof init?.body === "string" ? init.body : "{}";
        const body = JSON.parse(bodyText) as { assignedTemplate?: string };

        screensPayload = {
          screens: screensPayload.screens.map((screen) =>
            screen.screenId === screenId
              ? {
                  ...screen,
                  assignedTemplate: body.assignedTemplate ?? screen.assignedTemplate
                }
              : screen
          )
        };

        const updated = screensPayload.screens.find((screen) => screen.screenId === screenId);

        if (!updated) {
          return new Response(JSON.stringify({ error: "Screen not found" }), {
            status: 404,
            headers: { "content-type": "application/json" }
          });
        }

        return new Response(JSON.stringify(updated), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.includes("/api/screens/") && url.endsWith("/name") && method === "PUT") {
        const screenId = url.split("/")[3] ?? "";
        const bodyText = typeof init?.body === "string" ? init.body : "{}";
        const body = JSON.parse(bodyText) as { screenName?: string };

        screensPayload = {
          screens: screensPayload.screens.map((screen) =>
            screen.screenId === screenId
              ? {
                  ...screen,
                  screenName: body.screenName ?? screen.screenName
                }
              : screen
          )
        };

        const updated = screensPayload.screens.find((screen) => screen.screenId === screenId);

        if (!updated) {
          return new Response(JSON.stringify({ error: "Screen not found" }), {
            status: 404,
            headers: { "content-type": "application/json" }
          });
        }

        return new Response(JSON.stringify(updated), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.endsWith("/api/themes") && method === "POST") {
        themesList = [...themesList, { id: "2", name: "New Theme" }];

        return new Response(
          JSON.stringify({
            id: "2",
            name: "New Theme",
            backgroundType: "solid",
            backgroundColor: "#111111",
            fontFamily: "Inter",
            fontSize: 48,
            fontColor: "#ffffff",
            textAlign: "center",
            isDefault: false
          }),
          {
            status: 201,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.includes("/api/themes/") && method === "GET") {
        const id = url.split("/").at(-1) ?? "1";

        return new Response(
          JSON.stringify({
            id,
            name: id === "1" ? "Default Theme" : "Theme",
            backgroundType: "solid",
            backgroundColor: "#000000",
            fontFamily: "Inter",
            fontSize: 48,
            fontColor: "#ffffff",
            textAlign: "center",
            isDefault: id === "1"
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.includes("/api/themes/") && method === "PUT") {
        const id = url.split("/").at(-1) ?? "1";

        return new Response(
          JSON.stringify({
            id,
            name: "Updated Theme",
            backgroundType: "solid",
            backgroundColor: "#222222",
            fontFamily: "Inter",
            fontSize: 48,
            fontColor: "#ffffff",
            textAlign: "center",
            isDefault: false
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.includes("/api/themes/") && method === "DELETE") {
        const id = url.split("/").at(-1) ?? "";
        themesList = themesList.filter((theme) => theme.id !== id);

        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }


      if ((url.endsWith("/api/services/1") || url.endsWith("/api/services/2")) && method === "GET") {
        const serviceId = url.endsWith("/api/services/2") ? "2" : "1";

        return new Response(
          JSON.stringify({
            id: serviceId,
            name: serviceId === "2" ? "Mixed Service" : "Service Test",
            createdAt: new Date(2026, 0, 1).toISOString(),
            updatedAt: new Date(2026, 0, 1).toISOString(),
            items: []
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      return new Response(JSON.stringify({ error: "Unexpected request" }), {
        status: 500,
        headers: { "content-type": "application/json" }
      });
    });

    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("WebSocket", MockWebSocket);
    vi.stubGlobal("confirm", vi.fn(() => true));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("renders shell regions and establishes websocket connection", async () => {
    screensPayload = {
      screens: [
        {
          screenId: "display-main",
          screenName: "Main Projector",
          assignedTemplate: "main-projector",
          connectionStatus: "online",
          clientId: "display-main"
        }
      ]
    };

    render(Page);

    expect(screen.getByText("Worship Presenter")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Library Panel" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Service Builder" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Preview Pane" })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Custom Slides" })).toBeInTheDocument();
      expect(screen.getByText(/WebSocket: Connected/i)).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Screen Management" })).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "Screen name display-main" })).toHaveValue("Main Projector");
      expect(screen.getByText("online")).toBeInTheDocument();
    });

    expect(MockWebSocket.instances).toHaveLength(1);
    expect(MockWebSocket.instances[0]?.url).toContain("/ws");
    expect(MockWebSocket.instances[0]?.url).toContain("type=control");
    expect(MockWebSocket.instances[0]?.url).toContain("clientId=");
  });

  test("can create a service from the service toolbar", async () => {
    render(Page);

    await fireEvent.click(screen.getByRole("button", { name: "Create Service" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/services",
        expect.objectContaining({ method: "POST" })
      );
    });
  });

  test("applies websocket live state updates to preview pane", async () => {
    render(Page);

    const socket = await waitFor(() => {
      const instance = MockWebSocket.instances[0];
      expect(instance).toBeDefined();
      return instance;
    });

    socket.emitMessage({
      type: "live:state",
      payload: {
        state: "live",
        blanked: false,
        isLive: true,
        currentServiceId: "1",
        currentItemId: "10",
        currentItemIndex: 0,
        currentSlideIndex: 1,
        slide: {
          id: "10:1",
          text: "WebSocket pushed slide"
        }
      }
    } satisfies SyncMessage<"live:state">);

    await waitFor(() => {
      expect(screen.getByText(/WebSocket pushed slide/i)).toBeInTheDocument();
    });

    socket.emitMessage({
      type: "live:state",
      payload: {
        state: "live",
        blanked: true,
        isLive: true,
        slide: {
          id: "10:1",
          text: "WebSocket pushed slide"
        }
      }
    } satisfies SyncMessage<"live:state">);

    await waitFor(() => {
      expect(screen.getByText(/Output is currently blanked/i)).toBeInTheDocument();
    });
  });

  test("keeps the onboarding checklist hidden after reload when screens and live state restore a completed setup", async () => {
    screensPayload = {
      screens: [
        {
          screenId: "display-main",
          screenName: "Main Projector",
          assignedTemplate: "main-projector",
          connectionStatus: "online",
          clientId: "display-main"
        }
      ]
    };
    window.localStorage.setItem(onboardingCompletionStorageKey, "true");

    render(Page);

    const socket = await waitFor(() => {
      const instance = MockWebSocket.instances[0];
      expect(instance).toBeDefined();
      return instance;
    });

    socket.emitMessage({
      type: "live:state",
      payload: {
        state: "live",
        blanked: false,
        isLive: true,
        currentServiceId: "1",
        currentItemId: "10",
        currentItemIndex: 0,
        currentSlideIndex: 0,
        slide: {
          id: "10:0",
          text: "Restored live slide"
        }
      }
    } satisfies SyncMessage<"live:state">);

    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Getting started checklist" })).not.toBeInTheDocument();
    });
  });

  test("persists onboarding completion once the service, display, and live-state steps are all satisfied", async () => {
    screensPayload = {
      screens: [
        {
          screenId: "display-main",
          screenName: "Main Projector",
          assignedTemplate: "main-projector",
          connectionStatus: "online",
          clientId: "display-main"
        }
      ]
    };

    render(Page);

    const socket = await waitFor(() => {
      const instance = MockWebSocket.instances[0];
      expect(instance).toBeDefined();
      return instance;
    });

    socket.emitMessage({
      type: "live:state",
      payload: {
        state: "live",
        blanked: false,
        isLive: true,
        currentServiceId: "1",
        currentItemId: "10",
        currentItemIndex: 0,
        currentSlideIndex: 0,
        slide: {
          id: "10:0",
          text: "Completed live slide"
        }
      }
    } satisfies SyncMessage<"live:state">);

    await waitFor(() => {
      expect(window.localStorage.getItem(onboardingCompletionStorageKey)).toBe("true");
      expect(screen.queryByRole("region", { name: "Getting started checklist" })).not.toBeInTheDocument();
    });
  });

  test("shows the onboarding checklist again when persisted completion reloads into an incomplete screen setup", async () => {
    screensPayload = {
      screens: [
        {
          screenId: "display-main",
          screenName: "Main Projector",
          assignedTemplate: "main-projector",
          connectionStatus: "offline",
          clientId: "display-main"
        }
      ]
    };
    window.localStorage.setItem(onboardingCompletionStorageKey, "true");

    render(Page);

    const socket = await waitFor(() => {
      const instance = MockWebSocket.instances[0];
      expect(instance).toBeDefined();
      return instance;
    });

    socket.emitMessage({
      type: "live:state",
      payload: {
        state: "live",
        blanked: false,
        isLive: true,
        currentServiceId: "1",
        currentItemId: "10",
        currentItemIndex: 0,
        currentSlideIndex: 0,
        slide: {
          id: "10:0",
          text: "Live but no connected screen"
        }
      }
    } satisfies SyncMessage<"live:state">);

    await waitFor(() => {
      expect(window.localStorage.getItem(onboardingCompletionStorageKey)).toBe("false");
      expect(screen.getByRole("region", { name: "Getting started checklist" })).toBeInTheDocument();
    });
  });

  test("song search ignores stale responses from earlier requests", async () => {
    songsByQuery = {
      old: [{ id: "song-old", title: "Old Song", sectionCount: 1 }],
      new: [{ id: "song-new", title: "New Song", sectionCount: 1 }]
    };
    songResponseDelayByQueryMs = {
      old: 40,
      new: 0
    };

    render(Page);

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Songs" })).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("tab", { name: "Songs" }));

    const searchInput = screen.getByRole("searchbox", { name: "Search songs" });
    await fireEvent.input(searchInput, { target: { value: "old" } });
    await fireEvent.input(searchInput, { target: { value: "new" } });

    await waitFor(() => {
      expect(screen.getByText("New Song")).toBeInTheDocument();
    });

    await waitFor(() => {
      const oldRequest = fetchMock.mock.calls.some((call) => String(call[0]).includes("/api/plugins/songs/search?q=old"));
      expect(oldRequest).toBe(true);
      const newRequest = fetchMock.mock.calls.some((call) => String(call[0]).includes("/api/plugins/songs/search?q=new"));
      expect(newRequest).toBe(true);
    });

    await new Promise((resolve) => setTimeout(resolve, 60));

    expect(screen.queryByText("Old Song")).not.toBeInTheDocument();
    expect(screen.getByText("New Song")).toBeInTheDocument();
  });

  test("image upload retries library refresh and removes temporary state when refresh still fails", async () => {
    failImagesRefreshAfterUpload = true;

    const selectedFile = new File(["pixel"], "upload-fail.png", { type: "image/png" });
    const fileList = {
      0: selectedFile,
      length: 1,
      item: (index: number) => (index === 0 ? selectedFile : null),
      [Symbol.iterator]: function* () {
        yield selectedFile;
      }
    } as unknown as FileList;

    const inputClickSpy = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (this: HTMLInputElement) {
      Object.defineProperty(this, "files", {
        configurable: true,
        get: () => fileList
      });

      this.dispatchEvent(new Event("change"));
    });

    render(Page);

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Images" })).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("tab", { name: "Images" }));
    await fireEvent.click(screen.getByRole("button", { name: "Upload" }));

    await waitFor(() => {
      expect(screen.getByText(/image refresh failed after retry/i)).toBeInTheDocument();
    });

    expect(screen.queryByText("upload-fail.png")).not.toBeInTheDocument();

    const imageListRequests = fetchMock.mock.calls.filter(
      (call) => String(call[0]).endsWith("/api/plugins/images") && (call[1]?.method ?? "GET") === "GET"
    );
    expect(imageListRequests.length).toBeGreaterThanOrEqual(3);

    inputClickSpy.mockRestore();
  });

  test("blocks add-to-service for temporary image entries", async () => {
    imagesPayload = {
      images: [
        {
          id: "temp-image:stale",
          filename: "Pending Upload",
          path: "/media/images/pending.png",
          groupId: null,
          groupName: null,
          createdAt: new Date(2026, 0, 1).toISOString()
        }
      ],
      groups: []
    };

    render(Page);

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Images" })).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("tab", { name: "Images" }));

    const addButton = await screen.findByRole("button", { name: "Add Pending Upload to service" });
    expect(addButton).toBeDisabled();
    expect(addButton).toHaveTextContent("Upload pending");

    await fireEvent.click(addButton);

    expect(addServiceItemRequests).toHaveLength(0);
  });

  test("images library supports group creation, assignment, and deletion", async () => {
    imagesPayload = {
      images: [
        {
          id: "img-1",
          filename: "Cross",
          path: "/media/images/cross.jpg",
          groupId: null,
          groupName: null,
          createdAt: new Date(2026, 0, 1).toISOString()
        }
      ],
      groups: []
    };

    render(Page);

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Images" })).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("tab", { name: "Images" }));

    await waitFor(() => {
      expect(screen.getByText("Cross")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Upload" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "New Group" })).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("button", { name: "Delete Cross" }));
    await fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(screen.getByText("Deleted Cross.")).toBeInTheDocument();
    });

    expect(screen.queryByText("Cross")).not.toBeInTheDocument();
  });

  test("media library supports upload, delete, and live playback controls", async () => {
    mediaPayload = {
      media: [
        {
          id: "1",
          filename: "Countdown.mp4",
          path: "/media/media/countdown.mp4",
          mimeType: "video/mp4",
          mediaType: "video",
          duration: 95,
          createdAt: new Date(2026, 0, 1).toISOString()
        }
      ]
    };

    render(Page);

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Media" })).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("tab", { name: "Media" }));

    await waitFor(() => {
      expect(screen.getByText("Countdown.mp4")).toBeInTheDocument();
      expect(screen.getByText("Type: Video")).toBeInTheDocument();
      expect(screen.getByText("Duration: 1:35")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Upload" })).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("button", { name: "Delete Countdown.mp4" }));
    await fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(screen.getByText("Deleted Countdown.mp4.")).toBeInTheDocument();
    });

    expect(screen.queryByText("Countdown.mp4")).not.toBeInTheDocument();

    MockWebSocket.instances[0]?.emitMessage({
      type: "live:state",
      payload: {
        state: "live",
        blanked: false,
        isLive: true,
        transitionType: "fade",
        transitionDurationMs: 300,
        currentServiceId: "1",
        currentItemId: "item-media-1",
        currentItemIndex: 0,
        currentSlideIndex: 0,
        mediaPlaybackState: {
          mediaId: "1",
          playbackState: "paused",
          updatedAt: new Date(2026, 0, 3).toISOString()
        },
        slide: {
          id: "slide-media-1",
          pluginType: "media",
          contentId: "1",
          text: "Uploaded 1.mp4"
        }
      }
    } as SyncMessage<"live:state">);

    await waitFor(() => {
      expect(screen.getByRole("group", { name: "Media playback controls" })).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("button", { name: "Play" }));
    await fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    await fireEvent.click(screen.getByRole("button", { name: "Stop" }));

    await waitFor(() => {
      const playCalled = fetchMock.mock.calls.some((call) => call[0] === "/api/live/media/play");
      const pauseCalled = fetchMock.mock.calls.some((call) => call[0] === "/api/live/media/pause");
      const stopCalled = fetchMock.mock.calls.some((call) => call[0] === "/api/live/media/stop");

      expect(playCalled).toBe(true);
      expect(pauseCalled).toBe(true);
      expect(stopCalled).toBe(true);
    });
  });

  test("screen management updates template and name via API", async () => {
    screensPayload = {
      screens: [
        {
          screenId: "display-stage",
          screenName: "Stage Right",
          assignedTemplate: "main-projector",
          connectionStatus: "online",
          clientId: "display-stage"
        }
      ]
    };

    render(Page);

    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: "Screen name display-stage" })).toHaveValue("Stage Right");
    });

    const templateSelect = screen.getByRole("combobox", { name: "Template for Stage Right" });
    await fireEvent.change(templateSelect, { target: { value: "lyrics-only" } });

    await waitFor(() => {
      const templateCall = fetchMock.mock.calls.find((call) => String(call[0]) === "/api/screens/display-stage/template");
      expect(templateCall).toBeDefined();
      expect(screen.getByText("Screen template updated.")).toBeInTheDocument();
      expect(screen.getByText("Text only")).toBeInTheDocument();
      expect(screen.getByLabelText("Template preview for Stage Right")).toBeInTheDocument();
    });

    const nameInput = screen.getByLabelText("Screen name display-stage");
    await fireEvent.input(nameInput, { target: { value: "Stage Monitor" } });
    await fireEvent.blur(nameInput);

    await waitFor(() => {
      const nameCall = fetchMock.mock.calls.find((call) => String(call[0]) === "/api/screens/display-stage/name");
      expect(nameCall).toBeDefined();
      expect(screen.getByText("Screen renamed.")).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "Screen name display-stage" })).toHaveValue("Stage Monitor");
    });
  });

  test("screen list refreshes when display connect/disconnect websocket events arrive", async () => {
    screensPayload = {
      screens: []
    };

    render(Page);

    await waitFor(() => {
      expect(screen.getByText(/No display screens yet/i)).toBeInTheDocument();
    });

    screensPayload = {
      screens: [
        {
          screenId: "display-foyer",
          screenName: "Foyer TV",
          assignedTemplate: "lyrics-only",
          connectionStatus: "online",
          clientId: "display-foyer"
        }
      ]
    };

    MockWebSocket.instances[0]?.emitMessage({
      type: "display:connect",
      payload: {
        clientId: "display-foyer",
        connectionType: "display",
        reconnected: false
      }
    } as SyncMessage<"display:connect">);

    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: "Screen name display-foyer" })).toHaveValue("Foyer TV");
      expect(screen.getByText("online")).toBeInTheDocument();
    });

    screensPayload = {
      screens: [
        {
          screenId: "display-foyer",
          screenName: "Foyer TV",
          assignedTemplate: "lyrics-only",
          connectionStatus: "offline",
          clientId: null
        }
      ]
    };

    MockWebSocket.instances[0]?.emitMessage({
      type: "display:disconnect",
      payload: {
        clientId: "display-foyer",
        connectionType: "display"
      }
    } as SyncMessage<"display:disconnect">);

    await waitFor(() => {
      expect(screen.getByText("offline")).toBeInTheDocument();
    });
  });

  test("deletes a custom slide item through in-app confirmation", async () => {
    customSlideSets = [
      {
        id: "set-1",
        title: "Welcome",
        slideCount: 2,
        createdAt: new Date(2026, 0, 1).toISOString(),
        updatedAt: new Date(2026, 0, 1).toISOString()
      }
    ];

    render(Page);

    await waitFor(() => {
      expect(screen.getByText("Welcome")).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("button", { name: "Delete Welcome" }));
    await fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(screen.getByText("Deleted Welcome.")).toBeInTheDocument();
    });

    expect(screen.queryByText("Welcome")).not.toBeInTheDocument();
  });

  test("editor dialogs lock body scroll and close on Escape", async () => {
    render(Page);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Create" })).toBeInTheDocument();
    });

    expect(document.body.style.overflow).toBe("");

    await fireEvent.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => {
      expect(screen.getByRole("dialog", { name: "Custom slides editor dialog" })).toBeInTheDocument();
    });

    expect(document.body.style.overflow).toBe("hidden");

    await fireEvent.keyDown(screen.getByRole("dialog", { name: "Custom slides editor dialog" }), { key: "Escape" });

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Custom slides editor dialog" })).not.toBeInTheDocument();
    });

    expect(document.body.style.overflow).toBe("");
  });

  test("confirmation dialog dismisses on Escape without deleting content", async () => {
    customSlideSets = [
      {
        id: "set-4",
        title: "Closing Prayer",
        slideCount: 1,
        createdAt: new Date(2026, 0, 1).toISOString(),
        updatedAt: new Date(2026, 0, 1).toISOString()
      }
    ];

    render(Page);

    await waitFor(() => {
      expect(screen.getByText("Closing Prayer")).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("button", { name: "Delete Closing Prayer" }));

    await waitFor(() => {
      expect(screen.getByRole("dialog", { name: "Confirm custom slide deletion" })).toBeInTheDocument();
    });

    expect(screen.getByText('Delete "Closing Prayer"? This cannot be undone.')).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");

    await fireEvent.keyDown(screen.getByRole("dialog", { name: "Confirm custom slide deletion" }), { key: "Escape" });

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Confirm custom slide deletion" })).not.toBeInTheDocument();
    });

    const deleteCall = fetchMock.mock.calls.find(
      (call) => String(call[0]) === "/api/plugins/custom-slides/set-4" && (call[1]?.method ?? "GET") === "DELETE"
    );

    expect(deleteCall).toBeUndefined();
    expect(document.body.style.overflow).toBe("");
  });

  test("shows explicit message when deleted item still appears after refresh", async () => {
    customSlideSets = [
      {
        id: "set-2",
        title: "Announcements",
        slideCount: 1,
        createdAt: new Date(2026, 0, 1).toISOString(),
        updatedAt: new Date(2026, 0, 1).toISOString()
      }
    ];
    preserveCustomSlideSetOnDelete = true;

    render(Page);

    await waitFor(() => {
      expect(screen.getByText("Announcements")).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("button", { name: "Delete Announcements" }));
    await fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(screen.getByText(/still visible/i)).toBeInTheDocument();
    });

    expect(screen.getByText("Announcements")).toBeInTheDocument();
  });

  test("shows refresh failure message when library reload fails after delete", async () => {
    customSlideSets = [
      {
        id: "set-3",
        title: "Call to Worship",
        slideCount: 2,
        createdAt: new Date(2026, 0, 1).toISOString(),
        updatedAt: new Date(2026, 0, 1).toISOString()
      }
    ];
    failCustomSlidesRefreshAfterDelete = true;

    render(Page);

    await waitFor(() => {
      expect(screen.getByText("Call to Worship")).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("button", { name: "Delete Call to Worship" }));
    await fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(screen.getByText(/library refresh failed/i)).toBeInTheDocument();
    });

    expect(screen.queryByText("Call to Worship")).not.toBeInTheDocument();
  });

  test("opens theme manager and creates a theme from settings", async () => {
    render(Page);

    await fireEvent.click(screen.getByRole("button", { name: "Open settings" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Theme Manager" })).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("button", { name: "New Theme" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Create Theme" })).toBeInTheDocument();
    });

    await fireEvent.input(screen.getByLabelText("Theme name"), {
      target: { value: "Evening Theme" }
    });

    await fireEvent.click(screen.getByRole("button", { name: "Create Theme" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/themes",
        expect.objectContaining({
          method: "POST"
        })
      );
    });
  });

  test("deletes a theme with confirmation from theme manager", async () => {
    render(Page);

    await fireEvent.click(screen.getByRole("button", { name: "Open settings" }));

    await waitFor(() => {
      expect(screen.getByText("Default Theme")).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(screen.getByRole("dialog", { name: "Confirm theme deletion" })).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("dialog", { name: "Confirm theme deletion" }).querySelector(".confirm")!);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/themes/1",
        expect.objectContaining({
          method: "DELETE"
        })
      );
    });
  });

  test("opens load dialog, previews saved service, and loads it", async () => {
    savedServiceFiles = [
      {
        fileName: "mixed-service.json",
        serviceName: "Mixed Service",
        savedAt: new Date(2026, 1, 2, 10, 15, 0).toISOString(),
        itemCount: 2
      }
    ];

    savedServicePreviewByFile = {
      "mixed-service.json": {
        fileName: "mixed-service.json",
        serviceName: "Mixed Service",
        savedAt: new Date(2026, 1, 2, 10, 15, 0).toISOString(),
        itemCount: 2,
        warningCount: 1,
        items: [
          {
            order: 0,
            pluginType: "songs",
            contentId: "1",
            themeId: "1",
            title: "Amazing Grace",
            metadata: { title: "Amazing Grace" },
            warnings: [],
            hasWarning: false
          },
          {
            order: 1,
            pluginType: "custom-slides",
            contentId: "9",
            themeId: null,
            title: "Call to Worship",
            metadata: { title: "Call to Worship" },
            warnings: ["missing-content"],
            hasWarning: true
          }
        ]
      }
    };

    render(Page);

    await fireEvent.click(screen.getByRole("button", { name: "Load" }));

    await waitFor(() => {
      expect(screen.getByRole("dialog", { name: "Load saved service" })).toBeInTheDocument();
      expect(screen.getByText("Preview: Mixed Service")).toBeInTheDocument();
      expect(screen.getByText(/Warning: missing-content/i)).toBeInTheDocument();
    });

    await fireEvent.click(screen.getByRole("button", { name: "Load Service" }));

    await waitFor(() => {
      const loadCalls = fetchMock.mock.calls.filter((call) => call[0] === "/api/services/load");
      expect(loadCalls.length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText(/Loaded Mixed Service with 1 warning/i)).toBeInTheDocument();
    });
  });

  test("saves current service and shows confirmation message", async () => {
    render(Page);

    await fireEvent.click(screen.getByRole("button", { name: "Create Service" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Save" })).not.toBeDisabled();
    });

    await fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/services/1/save",
        expect.objectContaining({ method: "POST" })
      );
      expect(screen.getByText(/Saved Service Test to service-test-20260201-090000\.json/i)).toBeInTheDocument();
    });
  });

  test("Ctrl+S triggers save shortcut", async () => {
    render(Page);

    await fireEvent.click(screen.getByRole("button", { name: "Create Service" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Save" })).not.toBeDisabled();
    });

    const event = new KeyboardEvent("keydown", {
      key: "s",
      ctrlKey: true
    });
    window.dispatchEvent(event);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/services/1/save",
        expect.objectContaining({ method: "POST" })
      );
    });
  });

});
