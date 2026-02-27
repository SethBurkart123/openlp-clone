import { render, screen, waitFor } from "@testing-library/svelte";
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
  beforeEach(() => {
    MockWebSocket.instances = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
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
            headers: {
              "content-type": "application/json"
            }
          }
        );
      })
    );

    vi.stubGlobal("WebSocket", MockWebSocket);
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
});
