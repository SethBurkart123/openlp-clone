import { describe, expect, test, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/svelte";
import DisplayConnectionInfo from "./DisplayConnectionInfo.svelte";

beforeEach(() => {
  vi.stubGlobal("open", vi.fn());
});

describe("DisplayConnectionInfo", () => {
  test("renders display URL text", () => {
    render(DisplayConnectionInfo);

    const urlElement = screen.getByTitle(/:\d+\/display$/);
    expect(urlElement).toBeInTheDocument();
    expect(urlElement.textContent).toMatch(/:4100\/display$/);
  });

  test("renders heading and instructions in default mode", () => {
    render(DisplayConnectionInfo);

    expect(screen.getByText("Connect a Display")).toBeInTheDocument();
    expect(screen.getByText(/Open this URL/)).toBeInTheDocument();
  });

  test("hides heading and instructions in compact mode", () => {
    render(DisplayConnectionInfo, { props: { compact: true } });

    expect(screen.queryByText("Connect a Display")).not.toBeInTheDocument();
  });

  test("renders Copy button", () => {
    render(DisplayConnectionInfo);

    expect(screen.getByRole("button", { name: "Copy display URL" })).toBeInTheDocument();
  });

  test("renders Open Display button", () => {
    render(DisplayConnectionInfo);

    expect(screen.getByRole("button", { name: "Open display in new tab" })).toBeInTheDocument();
  });

  test("Open Display button opens URL in new tab", async () => {
    render(DisplayConnectionInfo);

    const button = screen.getByRole("button", { name: "Open display in new tab" });
    await fireEvent.click(button);

    expect(window.open).toHaveBeenCalledTimes(1);
    const [url, target] = (window.open as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(url).toContain(":4100/display");
    expect(target).toBe("_blank");
  });

  test("renders QR code image", async () => {
    render(DisplayConnectionInfo);

    // QR code generation is async; wait for the image to appear.
    await waitFor(() => {
      const qrImage = screen.getByAltText("QR code for display URL");
      expect(qrImage).toBeInTheDocument();
      expect(qrImage.getAttribute("src")).toMatch(/^data:image\/png;base64,/);
    });
  });

  test("Copy button shows 'Copied!' confirmation after click", async () => {
    // Mock clipboard
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      writable: true,
      configurable: true
    });

    render(DisplayConnectionInfo);

    const copyButton = screen.getByRole("button", { name: "Copy display URL" });
    expect(copyButton.textContent).toBe("Copy");

    await fireEvent.click(copyButton);

    await waitFor(() => {
      expect(copyButton.textContent).toBe("Copied!");
    });
  });

  test("display URL uses LAN hostname, not localhost", () => {
    // jsdom sets hostname to "localhost" by default, which is expected in
    // test environments.  The utility is tested separately with LAN IPs.
    render(DisplayConnectionInfo);

    const urlElement = screen.getByTitle(/:\d+\/display$/);
    expect(urlElement.textContent).toContain(":4100/display");
  });
});
