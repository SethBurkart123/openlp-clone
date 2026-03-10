import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vitest";
import ThemeManager from "./ThemeManager.svelte";

describe("ThemeManager", () => {
  test("renders themes and calls callbacks for actions", async () => {
    const onOpenCreate = vi.fn();
    const onRefresh = vi.fn();
    const onOpenEdit = vi.fn();
    const onDelete = vi.fn();

    render(ThemeManager, {
      state: {
        themes: [
          { id: "1", name: "Default Theme" },
          { id: "2", name: "Blue Theme" }
        ],
        loading: false,
        deletingThemeId: null,
        saving: false,
        errorMessage: null,
        editorOpen: false,
        editorMode: "create",
        editingTheme: null
      },
      onClose: undefined,
      onRefresh,
      onOpenCreate,
      onOpenEdit,
      onDelete,
      onCloseEditor: undefined,
      onSaveTheme: undefined
    });

    expect(screen.getByRole("heading", { name: "Theme Manager" })).toBeInTheDocument();
    expect(screen.getByText("Default Theme")).toBeInTheDocument();

    await fireEvent.click(screen.getByRole("button", { name: "New Theme" }));
    await fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]!);
    await fireEvent.click(screen.getAllByRole("button", { name: "Delete" })[1]!);

    expect(onOpenCreate).toHaveBeenCalledOnce();
    expect(onRefresh).toHaveBeenCalledOnce();
    expect(onOpenEdit).toHaveBeenCalledWith("1");
    expect(onDelete).toHaveBeenCalledWith("2");
  });

  test("renders empty state and loading state", () => {
    const { rerender } = render(ThemeManager, {
      state: {
        themes: [],
        loading: true,
        deletingThemeId: null,
        saving: false,
        errorMessage: null,
        editorOpen: false,
        editorMode: "create",
        editingTheme: null
      },
      onClose: undefined,
      onRefresh: undefined,
      onOpenCreate: undefined,
      onOpenEdit: undefined,
      onDelete: undefined,
      onCloseEditor: undefined,
      onSaveTheme: undefined
    });

    expect(screen.getByText(/Loading themes/i)).toBeInTheDocument();

    rerender({
      state: {
        themes: [],
        loading: false,
        deletingThemeId: null,
        saving: false,
        errorMessage: null,
        editorOpen: false,
        editorMode: "create",
        editingTheme: null
      }
    });

    expect(screen.getByText("No themes found.")).toBeInTheDocument();
  });
});
