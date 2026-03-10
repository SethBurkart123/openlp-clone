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

  test("parseThemeSummary rejects null and non-object inputs", () => {
    expect(parseThemeSummary(null)).toBeNull();
    expect(parseThemeSummary(undefined)).toBeNull();
    expect(parseThemeSummary("string")).toBeNull();
    expect(parseThemeSummary(42)).toBeNull();
  });

  test("parseThemeSummary rejects entries with empty id or name", () => {
    expect(parseThemeSummary({ id: "", name: "Theme" })).toBeNull();
    expect(parseThemeSummary({ id: "1", name: "" })).toBeNull();
    expect(parseThemeSummary({ id: "1", name: "   " })).toBeNull();
    expect(parseThemeSummary({ id: 0, name: "Theme" })).toBeNull(); // 0 is not > 0
    expect(parseThemeSummary({ id: -5, name: "Theme" })).toBeNull();
    expect(parseThemeSummary({ id: 1.5, name: "Theme" })).toBeNull(); // not integer
  });

  test("parseThemeDetail rejects invalid backgroundType", () => {
    expect(
      parseThemeDetail({
        id: "1",
        name: "Theme",
        backgroundType: "video",
        fontFamily: "Arial",
        fontSize: 48,
        fontColor: "#fff",
        textAlign: "center"
      })
    ).toBeNull();
  });

  test("parseThemeDetail rejects missing or invalid font properties", () => {
    const base = {
      id: "1",
      name: "Theme",
      backgroundType: "solid",
      backgroundColor: "#000"
    };

    // Missing fontFamily
    expect(parseThemeDetail({ ...base, fontSize: 48, fontColor: "#fff", textAlign: "center" })).toBeNull();

    // Empty fontFamily
    expect(parseThemeDetail({ ...base, fontFamily: "", fontSize: 48, fontColor: "#fff", textAlign: "center" })).toBeNull();

    // Invalid textAlign
    expect(parseThemeDetail({ ...base, fontFamily: "Arial", fontSize: 48, fontColor: "#fff", textAlign: "justify" })).toBeNull();

    // Non-finite fontSize
    expect(parseThemeDetail({ ...base, fontFamily: "Arial", fontSize: Infinity, fontColor: "#fff", textAlign: "center" })).toBeNull();

    // Missing fontColor
    expect(parseThemeDetail({ ...base, fontFamily: "Arial", fontSize: 48, fontColor: "", textAlign: "center" })).toBeNull();
  });

  test("parseThemeDetail rejects solid without backgroundColor", () => {
    expect(
      parseThemeDetail({
        id: "1",
        name: "Theme",
        backgroundType: "solid",
        fontFamily: "Arial",
        fontSize: 48,
        fontColor: "#fff",
        textAlign: "center"
        // missing backgroundColor
      })
    ).toBeNull();
  });

  test("parseThemeDetail rejects image without backgroundImage", () => {
    expect(
      parseThemeDetail({
        id: "1",
        name: "Theme",
        backgroundType: "image",
        fontFamily: "Arial",
        fontSize: 48,
        fontColor: "#fff",
        textAlign: "center"
        // missing backgroundImage
      })
    ).toBeNull();
  });

  test("parseThemeDetail rejects gradient with fewer than 2 colors", () => {
    expect(
      parseThemeDetail({
        id: "1",
        name: "Theme",
        backgroundType: "gradient",
        backgroundGradient: {
          type: "linear",
          colors: ["#111"]
        },
        fontFamily: "Arial",
        fontSize: 48,
        fontColor: "#fff",
        textAlign: "center"
      })
    ).toBeNull();
  });

  test("parseThemeDetail rejects gradient with non-array colors", () => {
    expect(
      parseThemeDetail({
        id: "1",
        name: "Theme",
        backgroundType: "gradient",
        backgroundGradient: {
          type: "linear",
          colors: "not-an-array"
        },
        fontFamily: "Arial",
        fontSize: 48,
        fontColor: "#fff",
        textAlign: "center"
      })
    ).toBeNull();
  });

  test("parseThemeDetail rejects gradient with invalid type", () => {
    expect(
      parseThemeDetail({
        id: "1",
        name: "Theme",
        backgroundType: "gradient",
        backgroundGradient: {
          type: "conic",
          colors: ["#111", "#222"]
        },
        fontFamily: "Arial",
        fontSize: 48,
        fontColor: "#fff",
        textAlign: "center"
      })
    ).toBeNull();
  });

  test("parseThemeDetail handles gradient without angle", () => {
    const result = parseThemeDetail({
      id: "1",
      name: "Theme",
      backgroundType: "gradient",
      backgroundGradient: {
        type: "radial",
        colors: ["#111", "#222"]
      },
      fontFamily: "Arial",
      fontSize: 48,
      fontColor: "#fff",
      textAlign: "center"
    });

    expect(result?.backgroundGradient?.angle).toBeUndefined();
  });

  test("parseThemeDetail parses valid solid theme", () => {
    const result = parseThemeDetail({
      id: "1",
      name: "Dark",
      backgroundType: "solid",
      backgroundColor: "#000000",
      fontFamily: "Helvetica",
      fontSize: 64,
      fontColor: "#ffffff",
      textAlign: "left",
      isDefault: false
    });

    expect(result).toMatchObject({
      id: "1",
      name: "Dark",
      backgroundType: "solid",
      backgroundColor: "#000000",
      fontFamily: "Helvetica",
      fontSize: 64,
      fontColor: "#ffffff",
      textAlign: "left",
      isDefault: false
    });
  });
});
