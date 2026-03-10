import { render, screen, fireEvent } from "@testing-library/svelte";
import { describe, expect, test, vi } from "vitest";
import SongsEditor from "./SongsEditor.svelte";

describe("SongsEditor", () => {
  test("renders song metadata and section fields", () => {
    render(SongsEditor, {
      title: "Amazing Grace",
      author: "John Newton",
      songKey: "G",
      copyright: "Public Domain",
      sections: [
        { id: "sec-1", type: "verse", label: "Verse 1", lyrics: "Amazing grace" },
        { id: "sec-2", type: "chorus", label: "Chorus", lyrics: "My chains are gone" }
      ],
      isSaving: false,
      saveLabel: "Save Song",
      onTitleChange: undefined,
      onAuthorChange: undefined,
      onKeyChange: undefined,
      onCopyrightChange: undefined,
      onAddSection: undefined,
      onSectionTypeChange: undefined,
      onSectionLabelChange: undefined,
      onSectionLyricsChange: undefined,
      onMoveSection: undefined,
      onRemoveSection: undefined,
      onCancel: undefined,
      onSave: undefined
    });

    expect(screen.getByLabelText("Song title")).toHaveValue("Amazing Grace");
    expect(screen.getByLabelText("Song author")).toHaveValue("John Newton");
    expect(screen.getByLabelText("Song key")).toHaveValue("G");
    expect(screen.getByLabelText("Section 1 label")).toHaveValue("Verse 1");
    expect(screen.getByLabelText("Section 2 lyrics")).toHaveValue("My chains are gone");
  });

  test("emits callbacks for add/move/remove/save", async () => {
    const onAddSection = vi.fn();
    const onMoveSection = vi.fn();
    const onRemoveSection = vi.fn();
    const onSave = vi.fn();

    render(SongsEditor, {
      title: "Great Are You Lord",
      author: "All Sons & Daughters",
      songKey: "A",
      copyright: "©",
      sections: [
        { id: "sec-1", type: "verse", label: "Verse 1", lyrics: "You give life" },
        { id: "sec-2", type: "chorus", label: "Chorus", lyrics: "It's Your breath" }
      ],
      isSaving: false,
      saveLabel: "Save Song",
      onTitleChange: undefined,
      onAuthorChange: undefined,
      onKeyChange: undefined,
      onCopyrightChange: undefined,
      onAddSection,
      onSectionTypeChange: undefined,
      onSectionLabelChange: undefined,
      onSectionLyricsChange: undefined,
      onMoveSection,
      onRemoveSection,
      onCancel: undefined,
      onSave
    });

    await fireEvent.click(screen.getByRole("button", { name: "Add Section" }));
    await fireEvent.click(screen.getByRole("button", { name: "Move section 2 up" }));
    await fireEvent.click(screen.getByRole("button", { name: "Remove section 1" }));
    await fireEvent.click(screen.getByRole("button", { name: "Save Song" }));

    expect(onAddSection).toHaveBeenCalledTimes(1);
    expect(onMoveSection).toHaveBeenCalledWith("sec-2", "up");
    expect(onRemoveSection).toHaveBeenCalledWith("sec-1");
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  test("disables save when required fields are missing", () => {
    const { rerender } = render(SongsEditor, {
      title: "",
      author: "",
      songKey: "",
      copyright: "",
      sections: [{ id: "sec-1", type: "verse", label: "Verse 1", lyrics: "Text" }],
      isSaving: false,
      saveLabel: "Save Song",
      onTitleChange: undefined,
      onAuthorChange: undefined,
      onKeyChange: undefined,
      onCopyrightChange: undefined,
      onAddSection: undefined,
      onSectionTypeChange: undefined,
      onSectionLabelChange: undefined,
      onSectionLyricsChange: undefined,
      onMoveSection: undefined,
      onRemoveSection: undefined,
      onCancel: undefined,
      onSave: undefined
    });

    expect(screen.getByRole("button", { name: "Save Song" })).toBeDisabled();

    rerender({
      title: "Title",
      author: "",
      songKey: "",
      copyright: "",
      sections: [{ id: "sec-1", type: "verse", label: "", lyrics: "Text" }],
      isSaving: false,
      saveLabel: "Save Song",
      onTitleChange: undefined,
      onAuthorChange: undefined,
      onKeyChange: undefined,
      onCopyrightChange: undefined,
      onAddSection: undefined,
      onSectionTypeChange: undefined,
      onSectionLabelChange: undefined,
      onSectionLyricsChange: undefined,
      onMoveSection: undefined,
      onRemoveSection: undefined,
      onCancel: undefined,
      onSave: undefined
    });

    expect(screen.getByRole("button", { name: "Save Song" })).toBeDisabled();
  });
});
