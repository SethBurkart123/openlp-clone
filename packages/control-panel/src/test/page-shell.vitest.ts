import { render, screen, waitFor, fireEvent } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import Page from "../routes/+page.svelte";

class MockWebSocket {
  public static instances: MockWebSocket[] = [];

  public readonly url: string;
  public readyState = 0;
  private readonly listeners = new Map<string, Array<(event: Event | MessageEvent) => void>>();

  public constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);

    queueMicrotask(() => {
      this.readyState = 1;
      this.dispatch("open", new Event("open"));
    });
  }

  public addEventListener(type: string, handler: (event: Event | MessageEvent) => void): void {
    const handlers = this.listeners.get(type) ?? [];
    handlers.push(handler);
    this.listeners.set(type, handlers);
  }

  public removeEventListener(type: string, handler: (event: Event | MessageEvent) => void): void {
    const handlers = this.listeners.get(type) ?? [];
    this.listeners.set(
      type,
      handlers.filter((candidate) => candidate !== handler)
    );
  }

  public close(): void {
    this.readyState = 3;
    this.dispatch("close", new Event("close"));
  }

  private dispatch(type: string, event: Event | MessageEvent): void {
    for (const handler of this.listeners.get(type) ?? []) {
      handler(event);
    }
  }
}

describe("control-panel shell page", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    MockWebSocket.instances = [];

    const pluginPayload = {
      plugins: [
        {
          id: "custom-slides",
          name: "custom-slides",
          version: "0.1.0",
          label: "Custom Slides",
          description: "Create text slides"
        }
      ]
    };

    const createdService = {
      id: "1",
      name: "Service Test",
      createdAt: new Date(2026, 0, 1).toISOString(),
      updatedAt: new Date(2026, 0, 1).toISOString()
    };

    let serviceWithItems = {
      ...createdService,
      items: [] as Array<{
        id: string;
        serviceId: string;
        pluginType: string;
        contentId: string;
        order: number;
        themeId: string | null;
      }>
    };

    fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const url = String(input);

      if (url.endsWith("/api/plugins") && method === "GET") {
        return new Response(JSON.stringify(pluginPayload), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.endsWith("/api/services") && method === "POST") {
        return new Response(JSON.stringify(createdService), {
          status: 201,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.endsWith("/api/services/1/items") && method === "POST") {
        serviceWithItems = {
          ...serviceWithItems,
          items: [
            {
              id: "10",
              serviceId: "1",
              pluginType: "custom-slides",
              contentId: "custom-slides:1",
              order: 0,
              themeId: null
            }
          ]
        };

        return new Response(
          JSON.stringify({
            id: "10",
            serviceId: "1",
            pluginType: "custom-slides",
            contentId: "custom-slides:1",
            order: 0,
            themeId: null
          }),
          {
            status: 201,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/services/1") && method === "GET") {
        return new Response(JSON.stringify(serviceWithItems), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }

      if (url.endsWith("/api/services/1/items/reorder") && method === "PUT") {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "10",
                serviceId: "1",
                pluginType: "custom-slides",
                contentId: "custom-slides:1",
                order: 0,
                themeId: null
              }
            ]
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" }
          }
        );
      }

      if (url.endsWith("/api/services/1/items/10") && method === "DELETE") {
        serviceWithItems = {
          ...serviceWithItems,
          items: []
        };

        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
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

  test("renders main layout regions and connects websocket", async () => {
    render(Page);

    expect(screen.getByText("Worship Presenter")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Library Panel" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Service Builder" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Preview Pane" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go Live" })).toBeDisabled();

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Custom Slides" })).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText(/WebSocket: Connected/i)).toBeInTheDocument();
    });

    expect(MockWebSocket.instances).toHaveLength(1);
    expect(MockWebSocket.instances[0]?.url).toContain("/ws");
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
});
