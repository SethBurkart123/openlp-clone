import type { PluginSummary, ViewTemplateOption } from "$lib/types";

export const pluginEndpoint = "/api/plugins";
export const customSlidesEndpoint = "/api/plugins/custom-slides";
export const songsEndpoint = "/api/plugins/songs";
export const imagesEndpoint = "/api/plugins/images";
export const mediaEndpoint = "/api/plugins/media";
export const themesEndpoint = "/api/themes";
export const servicesEndpoint = "/api/services";
export const liveEndpoint = "/api/live";
export const screensEndpoint = "/api/screens";
export const viewTemplatesEndpoint = "/api/view-templates";
export const transitionSettingsEndpoint = "/api/settings/transition";
export const reconnectDelayMs = 1_500;
export const customSlidesPluginId = "custom-slides";
export const songsPluginId = "songs";
export const imagesPluginId = "images";
export const mediaPluginId = "media";
export const songSectionTypeOrder = ["verse", "chorus", "bridge", "pre-chorus", "tag", "intro", "outro"] as const;

export const defaultViewTemplates: ViewTemplateOption[] = [
  {
    id: "main-projector",
    label: "Main Projector",
    description: "Theme background, text, and plugin media",
    previewHtml:
      '<div style="width:100%;height:100%;display:grid;place-items:center;background:linear-gradient(145deg,#1e293b,#0f172a);color:#fff;border-radius:0.5rem;"><strong style="font-size:0.85rem">Main</strong></div>'
  },
  {
    id: "stage-monitor",
    label: "Stage Monitor",
    description: "Current text with next preview and section label",
    previewHtml:
      '<div style="width:100%;height:100%;display:grid;grid-template-rows:auto 1fr auto;padding:.35rem;background:#020617;color:#dbeafe;border-radius:0.5rem;"><small style="opacity:.78">Verse 1</small><div style="display:grid;place-items:center;font-size:.55rem;text-align:center">Current</div><small style="opacity:.7">Next…</small></div>'
  },
  {
    id: "lyrics-only",
    label: "Lyrics Only",
    description: "Plain dark background with text only",
    previewHtml:
      '<div style="width:100%;height:100%;display:grid;place-items:center;background:#000;color:#fff;border-radius:0.5rem;"><strong style="font-size:0.85rem">Lyrics</strong></div>'
  }
];

export const fallbackPlugin: PluginSummary = {
  id: customSlidesPluginId,
  name: customSlidesPluginId,
  version: "0.1.0",
  label: "Custom Slides",
  description: "Create text slides"
};

export const fallbackSongsPlugin: PluginSummary = {
  id: songsPluginId,
  name: songsPluginId,
  version: "0.1.0",
  label: "Songs",
  description: "Verse-structured song library"
};

export const fallbackImagesPlugin: PluginSummary = {
  id: imagesPluginId,
  name: imagesPluginId,
  version: "0.1.0",
  label: "Images",
  description: "Upload images and organize them into groups"
};

export const fallbackMediaPlugin: PluginSummary = {
  id: mediaPluginId,
  name: mediaPluginId,
  version: "0.1.0",
  label: "Media",
  description: "Upload video and audio files"
};

export const defaultLibraryTitlesByPlugin: Record<string, string[]> = {
  [customSlidesPluginId]: ["Welcome", "Announcements", "Benediction"],
  [songsPluginId]: ["Amazing Grace", "How Great Is Our God", "Doxology"],
  [mediaPluginId]: ["Intro Video", "Countdown", "Closing Audio"]
};
