import { render, screen, fireEvent } from "@testing-library/svelte";
import { describe, expect, test } from "vitest";
import LibraryPanel from "./LibraryPanel.svelte";

describe("LibraryPanel", () => {
  test("renders plugin tabs and empty content guidance", async () => {
    render(LibraryPanel, {
      plugins: [
        {
          id: "custom-slides",
          name: "custom-slides",
          version: "0.1.0",
          label: "Custom Slides",
          description: "Create text slides"
        },
        {
          id: "songs",
          name: "songs",
          version: "0.1.0",
          label: "Songs",
          description: "Song library"
        }
      ],
      selectedPluginId: "custom-slides"
    });

    expect(screen.getByRole("tab", { name: "Custom Slides" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Songs" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByText("Create text slides")).toBeInTheDocument();
    expect(screen.getByText(/No content in this library yet/i)).toBeInTheDocument();
  });

  test("handles plugin tab selection changes via callback", async () => {
    const selections: string[] = [];

    render(LibraryPanel, {
      plugins: [
        {
          id: "custom-slides",
          name: "custom-slides",
          version: "0.1.0",
          label: "Custom Slides"
        },
        {
          id: "songs",
          name: "songs",
          version: "0.1.0",
          label: "Songs"
        }
      ],
      selectedPluginId: "custom-slides",
      onPluginSelect: (pluginId: string) => {
        selections.push(pluginId);
      }
    });

    await fireEvent.click(screen.getByRole("tab", { name: "Songs" }));

    expect(selections).toEqual(["songs"]);
  });

  test("shows actionable empty state when no plugins exist", () => {
    render(LibraryPanel, {
      plugins: [],
      selectedPluginId: null
    });

    expect(screen.getByText(/No active plugins found/i)).toBeInTheDocument();
    expect(screen.getByText(/Enable or load a plugin/i)).toBeInTheDocument();
  });
});
