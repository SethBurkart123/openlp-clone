import { render, screen, fireEvent } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vitest";
import LiveControls from "./LiveControls.svelte";

describe("LiveControls", () => {
  test("renders all required control buttons", () => {
    render(LiveControls, {
      hasServiceItems: true,
      isConnected: true,
      onGoLive: undefined,
      onPrevious: undefined,
      onNext: undefined,
      onBlank: undefined
    });

    expect(screen.getByRole("button", { name: "Go Live" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Blank" })).toBeInTheDocument();
  });

  test("disables go live and shows guidance when service is empty", () => {
    render(LiveControls, {
      hasServiceItems: false,
      isConnected: true,
      onGoLive: undefined,
      onPrevious: undefined,
      onNext: undefined,
      onBlank: undefined
    });

    expect(screen.getByRole("button", { name: "Go Live" })).toBeDisabled();
    expect(screen.getByText(/Add at least one item to the service/i)).toBeInTheDocument();
  });

  test("shows media transport controls when media is live and invokes callbacks", async () => {
    const onMediaPlay = vi.fn();
    const onMediaPause = vi.fn();
    const onMediaStop = vi.fn();

    render(LiveControls, {
      hasServiceItems: true,
      isConnected: true,
      mediaIsLive: true,
      mediaPlaybackState: "paused",
      mediaPlaybackUpdating: false,
      onGoLive: undefined,
      onPrevious: undefined,
      onNext: undefined,
      onBlank: undefined,
      onMediaPlay,
      onMediaPause,
      onMediaStop
    });

    expect(screen.getByRole("group", { name: "Media playback controls" })).toBeInTheDocument();

    const play = screen.getByRole("button", { name: "Play" });
    const pause = screen.getByRole("button", { name: "Pause" });
    const stop = screen.getByRole("button", { name: "Stop" });

    expect(pause.className).toContain("active");

    await fireEvent.click(play);
    await fireEvent.click(pause);
    await fireEvent.click(stop);

    expect(onMediaPlay).toHaveBeenCalledTimes(1);
    expect(onMediaPause).toHaveBeenCalledTimes(1);
    expect(onMediaStop).toHaveBeenCalledTimes(1);
  });
});
