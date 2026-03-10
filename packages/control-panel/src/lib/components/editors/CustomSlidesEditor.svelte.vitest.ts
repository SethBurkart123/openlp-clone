import { render, screen, fireEvent } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vitest";
import CustomSlidesEditor from "./CustomSlidesEditor.svelte";

describe("CustomSlidesEditor", () => {
  test("renders title field and existing slides", () => {
    render(CustomSlidesEditor, {
      title: "Welcome",
      slides: [
        { id: "s1", text: "Line 1" },
        { id: "s2", text: "Line 2" }
      ],
      isSaving: false,
      saveLabel: "Save",
      onTitleChange: undefined,
      onSlideTextChange: undefined,
      onAddSlide: undefined,
      onRemoveSlide: undefined,
      onMoveSlide: undefined,
      onCancel: undefined,
      onSave: undefined
    });

    expect(screen.getByLabelText("Slide set title")).toHaveValue("Welcome");
    expect(screen.getByLabelText("Slide 1 text")).toHaveValue("Line 1");
    expect(screen.getByLabelText("Slide 2 text")).toHaveValue("Line 2");
  });

  test("emits callbacks for add/remove/move/save", async () => {
    const onAddSlide = vi.fn();
    const onRemoveSlide = vi.fn();
    const onMoveSlide = vi.fn();
    const onSave = vi.fn();

    render(CustomSlidesEditor, {
      title: "Welcome",
      slides: [{ id: "s1", text: "Line 1" }],
      isSaving: false,
      saveLabel: "Save",
      onTitleChange: undefined,
      onSlideTextChange: undefined,
      onAddSlide,
      onRemoveSlide,
      onMoveSlide,
      onCancel: undefined,
      onSave
    });

    await fireEvent.click(screen.getByRole("button", { name: "Add Slide" }));
    await fireEvent.click(screen.getByRole("button", { name: "Remove slide 1" }));
    await fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onAddSlide).toHaveBeenCalledTimes(1);
    expect(onRemoveSlide).toHaveBeenCalledWith("s1");
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onMoveSlide).toHaveBeenCalledTimes(0);
  });

  test("disables save when title or slide text is missing", () => {
    const { rerender } = render(CustomSlidesEditor, {
      title: "",
      slides: [{ id: "s1", text: "Line 1" }],
      isSaving: false,
      saveLabel: "Save",
      onTitleChange: undefined,
      onSlideTextChange: undefined,
      onAddSlide: undefined,
      onRemoveSlide: undefined,
      onMoveSlide: undefined,
      onCancel: undefined,
      onSave: undefined
    });

    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

    rerender({
      title: "Welcome",
      slides: [{ id: "s1", text: "" }],
      isSaving: false,
      saveLabel: "Save",
      onTitleChange: undefined,
      onSlideTextChange: undefined,
      onAddSlide: undefined,
      onRemoveSlide: undefined,
      onMoveSlide: undefined,
      onCancel: undefined,
      onSave: undefined
    });

    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });
});
