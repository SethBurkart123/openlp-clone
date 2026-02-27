import type { ViewTemplate } from "@worship-presenter/core";

const escapeHtml = (value: string): string => {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
};

const asRecord = (value: unknown): Record<string, unknown> | null => {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
};

const asNonEmptyString = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const readTextFromRecord = (record: Record<string, unknown>): string => {
  for (const key of ["text", "lyrics", "body", "title"]) {
    const value = asNonEmptyString(record[key]);

    if (value) {
      return value;
    }
  }

  const content = asRecord(record.content);

  if (content) {
    for (const key of ["text", "lyrics", "body", "title", "content"]) {
      const value = asNonEmptyString(content[key]);

      if (value) {
        return value;
      }
    }

    const lines = content.lines;

    if (Array.isArray(lines)) {
      const normalizedLines = lines
        .map((line) => (typeof line === "string" ? line.trim() : ""))
        .filter((line) => line.length > 0);

      if (normalizedLines.length > 0) {
        return normalizedLines.join("\n");
      }
    }
  }

  return "";
};

const readSlideText = (slideData: unknown): string => {
  if (typeof slideData === "string") {
    return slideData.trim();
  }

  if (!slideData || typeof slideData !== "object") {
    return "";
  }

  return readTextFromRecord(slideData as Record<string, unknown>);
};

const readThemeCss = (slideData: unknown): string | null => {
  const slideRecord = asRecord(slideData);

  if (!slideRecord) {
    return null;
  }

  const directCss = asNonEmptyString(slideRecord.themeCss);

  if (directCss) {
    return directCss;
  }

  return null;
};

const readHtml = (slideData: unknown): string | null => {
  const slideRecord = asRecord(slideData);

  if (!slideRecord) {
    return null;
  }

  const directHtml = asNonEmptyString(slideRecord.html);

  if (directHtml) {
    return directHtml;
  }

  const content = asRecord(slideRecord.content);

  if (!content) {
    return null;
  }

  const nestedHtml = asNonEmptyString(content.html);

  if (nestedHtml) {
    return nestedHtml;
  }

  return null;
};

const readSectionLabel = (slideData: unknown): string | null => {
  const slideRecord = asRecord(slideData);

  if (!slideRecord) {
    return null;
  }

  const content = asRecord(slideRecord.content);

  if (!content) {
    return null;
  }

  return asNonEmptyString(content.sectionLabel) ?? asNonEmptyString(content.label);
};

const renderTextLines = (text: string): string => {
  return escapeHtml(text).replaceAll(/\r?\n/g, "<br />");
};

const defaultThemeCss = [
  "background-color: #000000;",
  "color: #ffffff;",
  "font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;",
  "font-size: 64px;",
  "text-align: center;"
].join("\n");

const mainProjectorTemplate: ViewTemplate = {
  id: "main-projector",
  name: "Main Projector",
  description: "Full slide rendering with theme, text, and plugin media.",
  previewHtml:
    '<div style="width:100%;height:100%;display:grid;place-items:center;background:linear-gradient(145deg,#1e293b,#0f172a);color:#fff;border-radius:0.6rem;"><div style="text-align:center;font-family:Inter,sans-serif"><strong style="display:block;font-size:1.05rem">Main Projector</strong><span style="opacity:0.82;font-size:0.8rem">Theme + media + text</span></div></div>',
  render(slideData) {
    const explicitHtml = readHtml(slideData);

    if (explicitHtml) {
      return explicitHtml;
    }

    const themeCss = readThemeCss(slideData) ?? defaultThemeCss;
    const text = readSlideText(slideData);
    const renderedText = renderTextLines(text);

    return `<div class="slide-surface" style="${themeCss}"><p class="slide-text">${renderedText}</p></div>`;
  }
};

const stageMonitorTemplate: ViewTemplate = {
  id: "stage-monitor",
  name: "Stage Monitor",
  description: "Current lyric + next preview + section label on dark high-contrast surface.",
  previewHtml:
    '<div style="width:100%;height:100%;display:grid;background:#05070f;color:#dbeafe;border-radius:0.6rem;padding:0.75rem;font-family:Inter,sans-serif;grid-template-rows:auto 1fr auto;gap:0.55rem"><strong style="font-size:0.86rem;opacity:.8">Verse 1</strong><div style="display:grid;place-items:center;font-size:0.95rem;text-align:center;font-weight:600">Current line</div><div style="border-top:1px solid #1e293b;padding-top:.45rem;font-size:.78rem;opacity:.72">Next: preview line</div></div>',
  render(slideData, context) {
    const currentText = readSlideText(slideData);
    const nextText = readSlideText(context.nextSlide);
    const sectionLabel = readSectionLabel(slideData) ?? "Current";

    return `<div class="stage-monitor-template" style="width:100%;height:100%;display:grid;grid-template-rows:auto 1fr auto;gap:clamp(0.6rem,1.3vw,1rem);padding:clamp(1.1rem,2vw,1.9rem);background:#020617;color:#f8fafc;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;"><header style="display:flex;justify-content:space-between;align-items:center;gap:1rem;"><span style="font-size:clamp(0.78rem,1.1vw,1rem);letter-spacing:0.08em;text-transform:uppercase;color:#93c5fd;">${escapeHtml(sectionLabel)}</span><span style="font-size:clamp(0.72rem,0.95vw,0.9rem);letter-spacing:0.06em;text-transform:uppercase;color:#64748b;">${escapeHtml(context.screenName ?? "Stage")}</span></header><main style="display:grid;align-content:center;"><p style="margin:0;font-size:clamp(2rem,5.4vw,5rem);line-height:1.12;font-weight:700;text-align:center;white-space:pre-wrap;">${renderTextLines(currentText)}</p></main><footer style="border-top:1px solid #1e293b;padding-top:0.7rem;"><p style="margin:0;font-size:clamp(0.95rem,1.8vw,1.5rem);line-height:1.28;color:#cbd5e1;white-space:pre-wrap;"><span style="display:inline-block;margin-right:0.45rem;color:#64748b;letter-spacing:0.05em;text-transform:uppercase;font-size:0.72em;">Next</span>${renderTextLines(nextText.length > 0 ? nextText : "—")}</p></footer></div>`;
  }
};

const lyricsOnlyTemplate: ViewTemplate = {
  id: "lyrics-only",
  name: "Lyrics Only",
  description: "Text-only rendering with plain dark background.",
  previewHtml:
    '<div style="width:100%;height:100%;display:grid;place-items:center;background:#05070f;color:#f8fafc;border-radius:0.6rem;font-family:Inter,sans-serif;text-align:center"><div><strong style="display:block;font-size:1rem">Lyrics Only</strong><span style="opacity:.7;font-size:.8rem">No theme background or media</span></div></div>',
  render(slideData) {
    const text = readSlideText(slideData);

    return `<div class="lyrics-only-template" style="width:100%;height:100%;display:grid;place-items:center;padding:clamp(1.8rem,4vw,4rem);background:#000000;color:#ffffff;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;"><p style="margin:0;font-size:clamp(2.4rem,6.8vw,6.3rem);line-height:1.15;text-align:center;white-space:pre-wrap;">${renderTextLines(text)}</p></div>`;
  }
};

export const builtInViewTemplates: ViewTemplate[] = [mainProjectorTemplate, stageMonitorTemplate, lyricsOnlyTemplate];
