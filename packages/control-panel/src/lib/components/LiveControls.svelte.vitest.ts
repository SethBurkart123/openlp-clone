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

  test("invokes callbacks when controls are clicked", async () => {
    const onGoLive = vi.fn();
    const onPrevious = vi.fn();
    const onNext = vi.fn();
    const onBlank = vi.fn();

    render(LiveControls, {
      hasServiceItems: true,
      isConnected: true,
      onGoLive,
      onPrevious,
      onNext,
      onBlank
    });

    await fireEvent.click(screen.getByRole("button", { name: "Go Live" }));
    await fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    await fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await fireEvent.click(screen.getByRole("button", { name: "Blank" }));

    expect(onGoLive).toHaveBeenCalledTimes(1);
    expect(onPrevious).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onBlank).toHaveBeenCalledTimes(1);
  });
});
