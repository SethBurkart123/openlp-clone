import { describe, expect, test } from "vitest";
import { parseScreenSummary, parseViewTemplateOption, sortScreens } from "./screens";

describe("screen utilities", () => {
  test("parseScreenSummary rejects null and non-object inputs", () => {
    expect(parseScreenSummary(null)).toBeNull();
    expect(parseScreenSummary(undefined)).toBeNull();
    expect(parseScreenSummary("string")).toBeNull();
    expect(parseScreenSummary(42)).toBeNull();
  });

  test("parseScreenSummary rejects entries with missing required fields", () => {
    expect(parseScreenSummary({ screenId: "", screenName: "Test", assignedTemplate: "main", connectionStatus: "online" })).toBeNull();
    expect(parseScreenSummary({ screenId: "s1", screenName: "", assignedTemplate: "main", connectionStatus: "online" })).toBeNull();
    expect(parseScreenSummary({ screenId: "s1", screenName: "Test", assignedTemplate: "", connectionStatus: "online" })).toBeNull();
    expect(parseScreenSummary({ screenId: "s1", screenName: "Test", assignedTemplate: "main", connectionStatus: "active" })).toBeNull(); // invalid status
  });

  test("parseScreenSummary handles null clientId correctly", () => {
    const result = parseScreenSummary({
      screenId: "s1",
      screenName: "Main",
      assignedTemplate: "main-projector",
      connectionStatus: "online",
      clientId: null
    });

    expect(result?.clientId).toBeNull();
  });

  test("parseScreenSummary handles non-string clientId", () => {
    const result = parseScreenSummary({
      screenId: "s1",
      screenName: "Main",
      assignedTemplate: "main-projector",
      connectionStatus: "offline",
      clientId: 42
    });

    expect(result?.clientId).toBeNull();
  });

  test("parseViewTemplateOption rejects null and entries with missing id/name", () => {
    expect(parseViewTemplateOption(null)).toBeNull();
    expect(parseViewTemplateOption({})).toBeNull();
    expect(parseViewTemplateOption({ id: "", name: "Template" })).toBeNull();
    expect(parseViewTemplateOption({ id: "t1", name: "" })).toBeNull();
  });

  test("parseViewTemplateOption extracts description and previewHtml", () => {
    const result = parseViewTemplateOption({
      id: "custom",
      name: "Custom",
      description: " Description text ",
      previewHtml: " <div>Preview</div> "
    });

    expect(result?.id).toBe("custom");
    expect(result?.label).toBe("Custom");
    expect(result?.description).toBe("Description text");
    expect(result?.previewHtml).toBe("<div>Preview</div>");
  });

  test("parseViewTemplateOption omits empty description and previewHtml", () => {
    const result = parseViewTemplateOption({
      id: "simple",
      name: "Simple",
      description: "",
      previewHtml: ""
    });

    expect(result).toBeDefined();
    expect(result?.description).toBeUndefined();
    expect(result?.previewHtml).toBeUndefined();
  });


  test("parses valid screen summaries and trims fields", () => {
    expect(
      parseScreenSummary({
        screenId: " display-main ",
        screenName: " Main Projector ",
        assignedTemplate: " lyrics-only ",
        connectionStatus: "online",
        clientId: "client-1"
      })
    ).toEqual({
      screenId: "display-main",
      screenName: "Main Projector",
      assignedTemplate: "lyrics-only",
      connectionStatus: "online",
      clientId: "client-1"
    });
  });

  test("rejects invalid screen summaries and sorts screen names case-insensitively", () => {
    expect(parseScreenSummary({ screenId: "", screenName: "A", assignedTemplate: "main", connectionStatus: "online" })).toBeNull();

    expect(
      sortScreens([
        { screenId: "2", screenName: "foyer", assignedTemplate: "main", connectionStatus: "online", clientId: null },
        { screenId: "1", screenName: "Main", assignedTemplate: "main", connectionStatus: "offline", clientId: null }
      ]).map((screen) => screen.screenName)
    ).toEqual(["foyer", "Main"]);
  });

  test("maps view template API responses to options", () => {
    expect(
      parseViewTemplateOption({
        id: "stage-monitor",
        name: " Stage Monitor ",
        description: " Next preview ",
        previewHtml: " <div>preview</div> "
      })
    ).toEqual({
      id: "stage-monitor",
      label: "Stage Monitor",
      description: "Next preview",
      previewHtml: "<div>preview</div>"
    });
  });
});
