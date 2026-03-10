import { render, screen, fireEvent } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vitest";
import ServiceBuilder from "./ServiceBuilder.svelte";

const sharedThemes = [
  { id: "1", name: "Default" },
  { id: "2", name: "Blue" }
];

describe("ServiceBuilder", () => {
  test("renders empty-state guidance for first-run services", () => {
    render(ServiceBuilder, {
      items: [],
      selectedItemId: null,
      themes: sharedThemes,
      onSelectItem: undefined,
      onMoveItem: undefined,
      onRemoveItem: undefined,
      onThemeChange: undefined,
      themeUpdatingItemId: null
    });

    expect(screen.getByText(/Service Builder/i)).toBeInTheDocument();
    expect(screen.getByText(/Your service is empty/i)).toBeInTheDocument();
    expect(screen.getByText(/selecting content from the Library Panel/i)).toBeInTheDocument();
  });

  test("renders service items and supports move and remove callbacks", async () => {
    const onSelectItem = vi.fn();
    const onMoveItem = vi.fn();
    const onRemoveItem = vi.fn();

    render(ServiceBuilder, {
      items: [
        {
          id: "item-1",
          title: "Welcome",
          pluginType: "custom-slides",
          contentId: "custom-slides:1",
          order: 0,
          themeId: null
        },
        {
          id: "item-2",
          title: "Song A",
          pluginType: "songs",
          contentId: "songs:1",
          order: 1,
          themeId: null
        }
      ],
      selectedItemId: "item-1",
      themes: sharedThemes,
      onSelectItem,
      onMoveItem,
      onRemoveItem,
      onThemeChange: undefined,
      themeUpdatingItemId: null
    });

    expect(screen.getByText("Welcome")).toBeInTheDocument();
    expect(screen.getByText("Song A")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Move Welcome down" })).toBeInTheDocument();

    await fireEvent.click(screen.getByRole("button", { name: "Move Welcome down" }));
    expect(onMoveItem).toHaveBeenCalledWith("item-1", "down");

    await fireEvent.click(screen.getByRole("button", { name: "Remove Song A" }));
    expect(onRemoveItem).toHaveBeenCalledWith("item-2");

    await fireEvent.click(screen.getByRole("button", { name: "Select item Welcome" }));
    expect(onSelectItem).toHaveBeenCalledWith("item-1");
  });

  test("disables up/down controls at boundaries", () => {
    render(ServiceBuilder, {
      items: [
        {
          id: "item-1",
          title: "First",
          pluginType: "custom-slides",
          contentId: "custom-slides:1",
          order: 0,
          themeId: null
        },
        {
          id: "item-2",
          title: "Second",
          pluginType: "songs",
          contentId: "songs:1",
          order: 1,
          themeId: null
        }
      ],
      selectedItemId: null,
      themes: sharedThemes,
      onSelectItem: undefined,
      onMoveItem: undefined,
      onRemoveItem: undefined,
      onThemeChange: undefined,
      themeUpdatingItemId: null
    });

    expect(screen.getByRole("button", { name: "Move First up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Second down" })).toBeDisabled();
  });

  test("handles per-item theme assignment callback", async () => {
    const onThemeChange = vi.fn();

    render(ServiceBuilder, {
      items: [
        {
          id: "item-1",
          title: "Welcome",
          pluginType: "custom-slides",
          contentId: "1",
          order: 0,
          themeId: null
        }
      ],
      selectedItemId: "item-1",
      themes: sharedThemes,
      onSelectItem: undefined,
      onMoveItem: undefined,
      onRemoveItem: undefined,
      onThemeChange,
      themeUpdatingItemId: null
    });

    const select = screen.getByLabelText("Theme selector");
    await fireEvent.change(select, { target: { value: "2" } });

    expect(onThemeChange).toHaveBeenCalledWith("item-1", "2");
  });
});
