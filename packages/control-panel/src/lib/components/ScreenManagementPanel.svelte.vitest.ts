import { describe, expect, test, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/svelte";
import ScreenManagementPanel from "./ScreenManagementPanel.svelte";
import type { ScreenSummary } from "$lib/types";

const templateOptions = [
  { id: "main-projector", label: "Main Projector" },
  { id: "stage-monitor", label: "Stage Monitor" },
  { id: "lyrics-only", label: "Lyrics Only" }
];

const sampleScreens: ScreenSummary[] = [
  {
    screenId: "display-main",
    screenName: "Main Projector",
    assignedTemplate: "main-projector",
    connectionStatus: "online",
    clientId: "display-main"
  },
  {
    screenId: "display-stage",
    screenName: "Stage Display",
    assignedTemplate: "stage-monitor",
    connectionStatus: "offline",
    clientId: null
  }
];

describe("ScreenManagementPanel", () => {
  test("renders screen rows with status and template controls", () => {
    render(ScreenManagementPanel, {
      props: {
        screens: sampleScreens,
        templates: templateOptions
      }
    });

    expect(screen.getByRole("textbox", { name: "Screen name display-main" })).toHaveValue("Main Projector");
    expect(screen.getByRole("textbox", { name: "Screen name display-stage" })).toHaveValue("Stage Display");
    expect(screen.getByText("online")).toBeInTheDocument();
    expect(screen.getByText("offline")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Template for Main Projector" })).toBeInTheDocument();
  });

  test("invokes template change and rename callbacks", async () => {
    const onTemplateChange = vi.fn();
    const onRename = vi.fn();

    render(ScreenManagementPanel, {
      props: {
        screens: sampleScreens,
        templates: templateOptions,
        onTemplateChange,
        onRename
      }
    });

    const templateSelect = screen.getByRole("combobox", { name: "Template for Main Projector" });
    await fireEvent.change(templateSelect, { target: { value: "lyrics-only" } });

    const nameInput = screen.getByLabelText("Screen name display-main");
    await fireEvent.input(nameInput, { target: { value: "Sanctuary LED" } });
    await fireEvent.blur(nameInput);

    expect(onTemplateChange).toHaveBeenCalledWith("display-main", "lyrics-only");
    expect(onRename).toHaveBeenCalledWith("display-main", "Sanctuary LED");
  });

  test("renders template description and preview", () => {
    render(ScreenManagementPanel, {
      props: {
        screens: sampleScreens,
        templates: templateOptions.map((template) => ({
          ...template,
          description: `${template.label} description`,
          previewHtml: `<div data-template-id="${template.id}">${template.label}</div>`
        }))
      }
    });

    expect(screen.getByText("Main Projector description")).toBeInTheDocument();
    expect(screen.getByLabelText("Template preview for Main Projector")).toBeInTheDocument();
    expect(screen.getByText("Stage Monitor description")).toBeInTheDocument();
  });


  test("sanitizes unsafe template preview markup before rendering", () => {
    render(ScreenManagementPanel, {
      props: {
        screens: [sampleScreens[0]!],
        templates: [
          {
            id: "main-projector",
            label: "Main Projector",
            previewHtml:
              '<img src="x" onerror="window.__xss = true"><script>window.__xss = true</script><a href="javascript:alert(1)" target="_blank">Unsafe</a><div data-safe="yes">Safe</div>'
          }
        ]
      }
    });

    const preview = screen.getByLabelText("Template preview for Main Projector");

    expect(preview.querySelector("script")).toBeNull();

    const img = preview.querySelector("img");
    expect(img).toBeNull();

    const link = preview.querySelector("a");
    expect(link).toBeNull();

    const safeNode = preview.querySelector("div[data-safe='yes']");
    expect(safeNode).not.toBeNull();
    expect(preview.innerHTML.toLowerCase()).not.toContain("javascript:");
  });

  test("does not invoke rename callback for unchanged or blank names", async () => {
    const onRename = vi.fn();

    render(ScreenManagementPanel, {
      props: {
        screens: sampleScreens,
        templates: templateOptions,
        onRename
      }
    });

    const nameInput = screen.getByLabelText("Screen name display-stage");

    await fireEvent.blur(nameInput);
    await fireEvent.input(nameInput, { target: { value: "   " } });
    await fireEvent.blur(nameInput);

    expect(onRename).not.toHaveBeenCalled();
  });
});

