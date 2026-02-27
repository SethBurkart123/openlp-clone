import type { Plugin, PluginContext } from "@worship-presenter/core";
import { renderCustomSlide } from "./renderer";

export { renderCustomSlide } from "./renderer";

const CUSTOM_SLIDES_TYPE_ID = "custom-slides";

export const customSlidesPlugin: Plugin = {
  name: "custom-slides",
  version: "0.1.0",
  initialize(context: PluginContext) {
    context.registerSlideType(
      {
        id: CUSTOM_SLIDES_TYPE_ID,
        label: "Custom Slides",
        description: "Multi-slide custom text sets"
      },
      renderCustomSlide
    );

    context.registerEditor(CUSTOM_SLIDES_TYPE_ID, {
      id: "custom-slides-editor",
      label: "Custom Slides",
      description: "Create and manage custom text slide sets"
    });
  },
  destroy() {
    // PluginManager handles resource cleanup for registered slide type and editor.
  }
};
