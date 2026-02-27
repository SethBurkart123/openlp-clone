import { render, screen, fireEvent } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vitest";
import type { LibraryItemSummary } from "$lib/types";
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
      addingContentId: null,
      managePluginIds: ["custom-slides"],
      deletingContentId: null,
      onCreateItem: undefined,
      onEditItem: undefined,
      onDeleteItem: undefined,
      songSearchQuery: "",
      onSongSearchQueryChange: undefined
    });

    await fireEvent.click(screen.getByRole("button", { name: "Add Welcome to service" }));

    expect(onAddToService).toHaveBeenCalledWith({
      pluginType: "custom-slides",
      contentId: "slide-set-1",
      title: "Welcome"
    });
  });

  test("shows create, edit, and delete controls for managed plugin", async () => {
    const onCreateItem = vi.fn();
    const onEditItem = vi.fn();
    const onDeleteItem = vi.fn();

    const item: LibraryItemSummary = {
      id: "slide-set-1",
      title: "Welcome",
      pluginType: "custom-slides",
      slideCount: 3
    };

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
        "custom-slides": [item]
      },
      onPluginSelect: undefined,
      onAddToService: undefined,
      addingContentId: null,
      managePluginIds: ["custom-slides"],
      deletingContentId: null,
      onCreateItem,
      onEditItem,
      onDeleteItem,
      songSearchQuery: "",
      onSongSearchQueryChange: undefined
    });

    await fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await fireEvent.click(screen.getByRole("button", { name: "Edit Welcome" }));
    await fireEvent.click(screen.getByRole("button", { name: "Delete Welcome" }));

    expect(onCreateItem).toHaveBeenCalledTimes(1);
    expect(onEditItem).toHaveBeenCalledWith(item);
    expect(onDeleteItem).toHaveBeenCalledWith(item);
    expect(screen.getByText("3 slides")).toBeInTheDocument();
  });

  test("renders images library controls with group assignment", async () => {
    const onAssignImageGroup = vi.fn();

    render(LibraryPanel, {
      plugins: [
        {
          id: "images",
          name: "images",
          version: "0.1.0",
          label: "Images"
        }
      ],
      selectedPluginId: "images",
      libraryItemsByPlugin: {
        images: [
          {
            id: "group:1",
            title: "Backgrounds",
            pluginType: "images",
            kind: "group",
            groupId: "1",
            groupName: "Backgrounds",
            slideCount: 2
          },
          {
            id: "img-1",
            title: "Cross",
            pluginType: "images",
            kind: "image",
            groupId: "1",
            groupName: "Backgrounds",
            thumbnailUrl: "/media/images/cross.jpg"
          }
        ]
      },
      onPluginSelect: undefined,
      onAddToService: vi.fn(),
      addingContentId: null,
      managePluginIds: ["images"],
      deletingContentId: null,
      imageGroupOptions: [
        {
          id: "1",
          name: "Backgrounds",
          imageCount: 2
        }
      ],
      assigningImageId: null,
      creatingImageGroup: false,
      onAssignImageGroup,
      onCreateImageGroup: vi.fn(),
      onCreateItem: vi.fn(),
      onEditItem: vi.fn(),
      onDeleteItem: vi.fn(),
      songSearchQuery: "",
      onSongSearchQueryChange: undefined
    });

    expect(screen.getByRole("button", { name: "Upload" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New Group" })).toBeInTheDocument();

    const groupSelect = screen.getByRole("combobox", { name: "Assign group for Cross" });
    await fireEvent.change(groupSelect, { target: { value: "1" } });

    expect(onAssignImageGroup).toHaveBeenCalledWith("img-1", "1");
    expect(screen.queryByRole("button", { name: "Edit Cross" })).not.toBeInTheDocument();
  });

  test("renders empty state when there are no plugins", () => {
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
