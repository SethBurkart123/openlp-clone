import { render, screen, fireEvent } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vitest";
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
      selectedPluginId: "custom-slides",
      libraryItemsByPlugin: {
        "custom-slides": [
          {
            id: "slide-set-1",
            title: "Welcome",
            pluginType: "custom-slides"
          }
        ]
      },
      onPluginSelect: undefined,
      onAddToService: undefined,
      addingContentId: null
    });

    expect(screen.getByRole("tab", { name: "Custom Slides" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Songs" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByText("Create text slides")).toBeInTheDocument();
    expect(screen.getByText("Welcome")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Welcome to service" })).toBeInTheDocument();
  });

  test("handles plugin tab selection changes via callback", async () => {
    const onPluginSelect = vi.fn();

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
      libraryItemsByPlugin: {},
      onPluginSelect,
      onAddToService: undefined,
      addingContentId: null
    });

    await fireEvent.click(screen.getByRole("tab", { name: "Songs" }));

    expect(onPluginSelect).toHaveBeenCalledWith("songs");
  });

  test("handles add-to-service callback", async () => {
    const onAddToService = vi.fn();

    render(LibraryPanel, {
      plugins: [
        {
          id: "custom-slides",
          name: "custom-slides",
          version: "0.1.0",
          label: "Custom Slides"
        }
      ],
      selectedPluginId: "custom-slides",
      libraryItemsByPlugin: {
        "custom-slides": [
          {
            id: "slide-set-1",
            title: "Welcome",
            pluginType: "custom-slides"
          }
        ]
      },
      onPluginSelect: undefined,
      onAddToService,
      addingContentId: null
    });

    await fireEvent.click(screen.getByRole("button", { name: "Add Welcome to service" }));

    expect(onAddToService).toHaveBeenCalledWith({
      pluginType: "custom-slides",
      contentId: "slide-set-1",
      title: "Welcome"
    });
  });

  test("shows actionable empty state when no plugins exist", () => {
    render(LibraryPanel, {
      plugins: [],
      selectedPluginId: null,
      libraryItemsByPlugin: {},
      onPluginSelect: undefined,
      onAddToService: undefined,
      addingContentId: null
    });

    expect(screen.getByText(/No active plugins found/i)).toBeInTheDocument();
    expect(screen.getByText(/Enable or load a plugin/i)).toBeInTheDocument();
  });
});
