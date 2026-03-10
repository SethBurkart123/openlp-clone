import { describe, expect, test } from "vitest";
import { parseScreenSummary, parseViewTemplateOption, sortScreens } from "./screens";

describe("screen utilities", () => {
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
