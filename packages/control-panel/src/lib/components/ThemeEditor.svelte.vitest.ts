import { fireEvent, render, screen } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vitest";
import ThemeEditor from "./ThemeEditor.svelte";

describe("ThemeEditor", () => {
  test("submits solid theme payload and shows preview", async () => {
    const onSave = vi.fn();

    render(ThemeEditor, {
      mode: "create",
      theme: null,
      isSaving: false,
      onCancel: undefined,
      onSave
    });

    await fireEvent.input(screen.getByLabelText("Theme name"), {
      target: { value: "Sunday Solid" }
    });
    await fireEvent.input(screen.getByLabelText("Solid color"), {
      target: { value: "#112233" }
    });
    await fireEvent.input(screen.getByLabelText("Font family"), {
      target: { value: "Roboto" }
    });
    await fireEvent.input(screen.getByLabelText("Font size"), {
      target: { value: "60" }
    });
    await fireEvent.input(screen.getByLabelText("Font color"), {
      target: { value: "#ffffff" }
    });

    const preview = screen.getByText("Amazing Grace").closest("div");
    expect(preview?.getAttribute("style")).toContain("background-color:");
    expect(preview?.getAttribute("style")).toContain("font-family: Roboto");

    await fireEvent.click(screen.getByRole("button", { name: "Create Theme" }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Sunday Solid",
        backgroundType: "solid",
        backgroundColor: "#112233",
        fontFamily: "Roboto",
        fontSize: 60,
        fontColor: "#ffffff",
        textAlign: "center",
        isDefault: false
      })
    );
  });

  test("submits gradient payload with type/colors/angle", async () => {
    const onSave = vi.fn();

    render(ThemeEditor, {
      mode: "create",
      theme: null,
      isSaving: false,
      onCancel: undefined,
      onSave
    });

    await fireEvent.input(screen.getByLabelText("Theme name"), {
      target: { value: "Gradient Theme" }
    });
    await fireEvent.change(screen.getByLabelText("Background type"), {
      target: { value: "gradient" }
    });
    await fireEvent.change(screen.getByLabelText("Gradient type"), {
      target: { value: "radial" }
    });
    await fireEvent.input(screen.getByLabelText("Gradient color 1"), {
      target: { value: "#111111" }
    });
    await fireEvent.input(screen.getByLabelText("Gradient color 2"), {
      target: { value: "#222222" }
    });
    await fireEvent.input(screen.getByLabelText("Gradient angle"), {
      target: { value: "45" }
    });

    const preview = screen.getByText("Amazing Grace").closest("div");
    expect(preview?.getAttribute("style")).toContain("radial-gradient");

    await fireEvent.click(screen.getByRole("button", { name: "Create Theme" }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Gradient Theme",
        backgroundType: "gradient",
        backgroundGradient: {
          type: "radial",
          colors: ["#111111", "#222222"],
          angle: 45
        }
      })
    );
  });

  test("requires image URL when image background is selected", async () => {
    const onSave = vi.fn();

    render(ThemeEditor, {
      mode: "create",
      theme: null,
      isSaving: false,
      onCancel: undefined,
      onSave
    });

    await fireEvent.input(screen.getByLabelText("Theme name"), {
      target: { value: "Image Theme" }
    });
    await fireEvent.change(screen.getByLabelText("Background type"), {
      target: { value: "image" }
    });

    const saveButton = screen.getByRole("button", { name: "Create Theme" });
    expect(saveButton).toBeDisabled();

    await fireEvent.input(screen.getByLabelText("Image URL"), {
      target: { value: "https://example.com/bg.jpg" }
    });

    expect(saveButton).not.toBeDisabled();
    await fireEvent.click(saveButton);

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        backgroundType: "image",
        backgroundImage: "https://example.com/bg.jpg"
      })
    );
  });
});
