import { describe, expect, test, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/svelte";
import TopNav from "./TopNav.svelte";

// Mock window.open for the Connect Display button.
beforeEach(() => {
  vi.stubGlobal("open", vi.fn());
});

describe("TopNav", () => {
  test("renders Connect Display button", () => {
    render(TopNav, {
      props: { connectionStatus: "connected" }
    });

    expect(screen.getByRole("button", { name: "Connect display" })).toBeInTheDocument();
  });

  test("Connect Display button opens display URL in new tab", async () => {
    render(TopNav, {
      props: { connectionStatus: "connected" }
    });

    const button = screen.getByRole("button", { name: "Connect display" });
    await fireEvent.click(button);

    expect(window.open).toHaveBeenCalledTimes(1);

    const [url, target, features] = (window.open as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(url).toContain(":4101/display");
    expect(target).toBe("_blank");
    expect(features).toContain("noopener");
  });

  test("renders connection status pill", () => {
    render(TopNav, {
      props: { connectionStatus: "connected" }
    });

    expect(screen.getByText("Connected")).toBeInTheDocument();
  });

  test("renders Settings button", () => {
    render(TopNav, {
      props: { connectionStatus: "connected" }
    });

    expect(screen.getByRole("button", { name: "Open settings" })).toBeInTheDocument();
  });
});
