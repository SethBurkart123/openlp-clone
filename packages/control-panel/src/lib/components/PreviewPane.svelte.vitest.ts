import { render, screen } from "@testing-library/svelte";
import { describe, expect, test } from "vitest";
import PreviewPane from "./PreviewPane.svelte";

describe("PreviewPane", () => {
  test("shows empty state when no live slide exists", () => {
    render(PreviewPane, {
      liveState: {
        state: "idle",
        slide: null,
        blanked: false
      }
    });

    expect(screen.getByText(/Preview Pane/i)).toBeInTheDocument();
    expect(screen.getByText(/Nothing is live yet/i)).toBeInTheDocument();
  });
});
