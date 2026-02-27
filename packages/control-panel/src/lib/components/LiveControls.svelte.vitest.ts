import { render, screen } from "@testing-library/svelte";
import { describe, expect, test } from "vitest";
import LiveControls from "./LiveControls.svelte";

describe("LiveControls", () => {
  test("renders all required control buttons", () => {
    render(LiveControls, {
      hasServiceItems: true,
      isConnected: true
    });

    expect(screen.getByRole("button", { name: "Go Live" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Blank" })).toBeInTheDocument();
  });

  test("disables go live and shows guidance when service is empty", () => {
    render(LiveControls, {
      hasServiceItems: false,
      isConnected: true
    });

    expect(screen.getByRole("button", { name: "Go Live" })).toBeDisabled();
    expect(screen.getByText(/Add at least one item to the service/i)).toBeInTheDocument();
  });
});
