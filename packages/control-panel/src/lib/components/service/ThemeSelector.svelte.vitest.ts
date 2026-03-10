import { render, screen, fireEvent } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vitest";
import ThemeSelector from "./ThemeSelector.svelte";

describe("ThemeSelector", () => {
  test("renders default option and provided themes", () => {
    render(ThemeSelector, {
      themes: [
        { id: "1", name: "Default" },
        { id: "2", name: "Blue" }
      ],
      value: "2",
      disabled: false,
      onChange: undefined
    });

    expect(screen.getByRole("option", { name: "Default Theme" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Blue" })).toBeInTheDocument();
  });

  test("emits selected theme and default fallback", async () => {
    const onChange = vi.fn();

    render(ThemeSelector, {
      themes: [
        { id: "1", name: "Default" },
        { id: "2", name: "Blue" }
      ],
      value: null,
      disabled: false,
      onChange
    });

    const select = screen.getByLabelText("Theme selector");

    await fireEvent.change(select, { target: { value: "2" } });
    await fireEvent.change(select, { target: { value: "" } });

    expect(onChange).toHaveBeenNthCalledWith(1, "2");
    expect(onChange).toHaveBeenNthCalledWith(2, null);
  });
});
