import { describe, expect, test } from "vitest";
import { parseThemeDetail, parseThemeSummary } from "./theme";

describe("theme utilities", () => {
  test("accepts numeric ids for theme summaries", () => {
    expect(parseThemeSummary({ id: 12, name: " Sunrise " })).toEqual({
      id: "12",
      name: "Sunrise"
    });
  });

  test("parses valid gradient and image theme payloads", () => {
    expect(
      parseThemeDetail({
        id: 1,
        name: "Gradient",
        backgroundType: "gradient",
        backgroundGradient: {
          type: "linear",
          colors: [" #111111 ", "#222222"],
          angle: 45
        },
        fontFamily: "Inter",
        fontSize: 64,
        fontColor: "#ffffff",
        textAlign: "center",
        isDefault: true
      })
    ).toMatchObject({
      id: "1",
      backgroundType: "gradient",
      backgroundGradient: {
        type: "linear",
        colors: ["#111111", "#222222"],
        angle: 45
      },
      isDefault: true
    });

    expect(
      parseThemeDetail({
        id: "2",
        name: "Backdrop",
        backgroundType: "image",
        backgroundImage: " /bg.jpg ",
        fontFamily: "Inter",
        fontSize: 56,
        fontColor: "#ffffff",
        textAlign: "left",
        isDefault: false
      })
    ).toMatchObject({
      backgroundType: "image",
      backgroundImage: "/bg.jpg"
    });
  });

  test("rejects malformed gradient payloads", () => {
    expect(
      parseThemeDetail({
        id: "3",
        name: "Broken Gradient",
        backgroundType: "gradient",
        backgroundGradient: {
          type: "radial",
          colors: ["#111111", "   "]
        },
        fontFamily: "Inter",
        fontSize: 42,
        fontColor: "#ffffff",
        textAlign: "right",
        isDefault: false
      })
    ).toBeNull();
  });
});
