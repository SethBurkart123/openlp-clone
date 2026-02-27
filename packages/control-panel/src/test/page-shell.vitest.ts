import { render, screen, waitFor, fireEvent } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { SyncMessage } from "@worship-presenter/core";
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

  beforeEach(() => {
    MockWebSocket.instances = [];

    customSlideSets = [];
    themesList = [{ id: "1", name: "Default Theme" }];
    preserveCustomSlideSetOnDelete = false;
    failCustomSlidesRefreshAfterDelete = false;
    customSlidesListRequestCount = 0;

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
        return new Response(
          JSON.stringify({
            songs: []
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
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


      if (url.endsWith("/api/services/1") && method === "GET") {
        return new Response(
          JSON.stringify({
            id: "1",
            name: "Service Test",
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
    render(Page);

    expect(screen.getByText("Worship Presenter")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Library Panel" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Service Builder" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Preview Pane" })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Custom Slides" })).toBeInTheDocument();
      expect(screen.getByText(/WebSocket: Connected/i)).toBeInTheDocument();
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

  test("deleting custom slides removes the item from library after refresh", async () => {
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
});
