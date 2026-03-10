<script lang="ts">
  import type { ScreenSummary, ViewTemplateOption } from "$lib/types";
  import DisplayConnectionInfo from "./DisplayConnectionInfo.svelte";

  interface Props {
    screens: ScreenSummary[];
    templates: ViewTemplateOption[];
    updatingTemplateScreenId?: string | null;
    renamingScreenId?: string | null;
    onTemplateChange?: (screenId: string, templateId: string) => void;
    onRename?: (screenId: string, nextName: string) => void;
  }

  let {
    screens,
    templates,
    updatingTemplateScreenId = null,
    renamingScreenId = null,
    onTemplateChange,
    onRename
  }: Props = $props();

  let draftNamesByScreenId = $state<Record<string, string>>({});

  const getDraftName = (screen: ScreenSummary): string => {
    const existing = draftNamesByScreenId[screen.screenId];
    return typeof existing === "string" ? existing : screen.screenName;
  };

  $effect(() => {
    const nextDrafts: Record<string, string> = { ...draftNamesByScreenId };
    let changed = false;
    const knownIds = new Set<string>();

    for (const screen of screens) {
      knownIds.add(screen.screenId);

      if (!Object.hasOwn(nextDrafts, screen.screenId)) {
        nextDrafts[screen.screenId] = screen.screenName;
        changed = true;
      }
    }

    for (const screenId of Object.keys(nextDrafts)) {
      if (!knownIds.has(screenId)) {
        delete nextDrafts[screenId];
        changed = true;
      }
    }

    if (changed) {
      draftNamesByScreenId = nextDrafts;
    }
  });

  const getTemplateById = (templateId: string): ViewTemplateOption | undefined => {
    return templates.find((template) => template.id === templateId);
  };

  const allowedPreviewTags = new Set([
    "div",
    "span",
    "p",
    "strong",
    "em",
    "b",
    "i",
    "u",
    "small",
    "br",
    "ul",
    "ol",
    "li",
    "code",
    "pre"
  ]);

  const allowedPreviewAttributes = new Set(["class", "title", "role", "href", "src", "alt", "target", "rel"]);
  const uriAttributes = new Set(["href", "src"]);

  const escapeHtml = (value: string): string => {
    return value
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  };

  const isSafeUriValue = (value: string): boolean => {
    const normalized = value.trim().toLowerCase();

    if (normalized.length === 0) {
      return true;
    }

    return !(normalized.startsWith("javascript:") || normalized.startsWith("vbscript:") || normalized.startsWith("data:"));
  };

  const sanitizeTemplatePreviewHtml = (value: string | undefined): string => {
    if (!value) {
      return "";
    }

    if (typeof DOMParser === "undefined") {
      return escapeHtml(value);
    }

    const parser = new DOMParser();
    const document = parser.parseFromString(`<div>${value}</div>`, "text/html");
    const root = document.body.firstElementChild;

    if (!root) {
      return "";
    }

    const sanitizeNode = (node: Node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === Node.COMMENT_NODE) {
          node.removeChild(child);
          continue;
        }

        if (child.nodeType !== Node.ELEMENT_NODE) {
          continue;
        }

        const element = child as HTMLElement;
        const tagName = element.tagName.toLowerCase();

        if (!allowedPreviewTags.has(tagName)) {
          const replacement = document.createTextNode(element.textContent ?? "");
          node.replaceChild(replacement, element);
          continue;
        }

        for (const attribute of [...element.attributes]) {
          const attributeName = attribute.name.toLowerCase();

          if (attributeName.startsWith("on") || attributeName === "style" || attributeName === "srcdoc") {
            element.removeAttribute(attribute.name);
            continue;
          }

          if (uriAttributes.has(attributeName) && !isSafeUriValue(attribute.value)) {
            element.removeAttribute(attribute.name);
            continue;
          }

          if (
            !allowedPreviewAttributes.has(attributeName) &&
            !attributeName.startsWith("aria-") &&
            !attributeName.startsWith("data-")
          ) {
            element.removeAttribute(attribute.name);
          }
        }

        if (tagName === "a" && element.getAttribute("target") === "_blank") {
          element.setAttribute("rel", "noopener noreferrer");
        }

        sanitizeNode(element);
      }
    };

    sanitizeNode(root);
    return root.innerHTML;
  };

  const getSanitizedTemplatePreviewHtml = (templateId: string): string => {
    return sanitizeTemplatePreviewHtml(getTemplateById(templateId)?.previewHtml);
  };

  const updateDraftName = (screenId: string, value: string) => {
    draftNamesByScreenId = {
      ...draftNamesByScreenId,
      [screenId]: value
    };
  };

  const commitRename = (screen: ScreenSummary) => {
    const nextName = (draftNamesByScreenId[screen.screenId] ?? screen.screenName).trim();

    if (nextName.length === 0 || nextName === screen.screenName) {
      draftNamesByScreenId = {
        ...draftNamesByScreenId,
        [screen.screenId]: screen.screenName
      };
      return;
    }

    onRename?.(screen.screenId, nextName);
  };
</script>

<section class="region screens-panel" aria-label="Screen management panel">
  <header>
    <h2>Screen Management</h2>
    <p class="help">Connected displays auto-appear here. Offline screens retain their template assignment.</p>
  </header>

  {#if screens.length === 0}
    <div class="empty-state">
      <p class="title">No display screens yet.</p>
      <DisplayConnectionInfo />
    </div>
  {:else}
    <ul class="screen-list" role="list">
      {#each screens as screen (screen.screenId)}
        <li>
          <div class="row top-row">
            <div class="name-block">
              <label for={`screen-name-${screen.screenId}`}>Name</label>
              <input
                id={`screen-name-${screen.screenId}`}
                type="text"
                value={getDraftName(screen)}
                oninput={(event) => updateDraftName(screen.screenId, (event.currentTarget as HTMLInputElement).value)}
                onblur={() => commitRename(screen)}
                onkeydown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    (event.currentTarget as HTMLInputElement).blur();
                  }
                }}
                disabled={renamingScreenId === screen.screenId}
                aria-label={`Screen name ${screen.screenId}`}
              />
            </div>

            <div class="status-block">
              <span class={`status ${screen.connectionStatus}`}>{screen.connectionStatus}</span>
              <small>{screen.screenId}</small>
            </div>
          </div>

          <div class="row bottom-row">
            <label for={`screen-template-${screen.screenId}`}>Template</label>
            <select
              id={`screen-template-${screen.screenId}`}
              value={screen.assignedTemplate}
              onchange={(event) => onTemplateChange?.(screen.screenId, (event.currentTarget as HTMLSelectElement).value)}
              disabled={updatingTemplateScreenId === screen.screenId}
              aria-label={`Template for ${screen.screenName}`}
            >
              {#each templates as template (template.id)}
                <option value={template.id}>{template.label}</option>
              {/each}
            </select>
            {#if getTemplateById(screen.assignedTemplate)?.description}
              <small class="template-help">{getTemplateById(screen.assignedTemplate)?.description}</small>
            {/if}
            {#if getTemplateById(screen.assignedTemplate)?.previewHtml}
              <div class="template-preview" aria-label={`Template preview for ${screen.screenName}`}>
                {@html getSanitizedTemplatePreviewHtml(screen.assignedTemplate)}
              </div>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .screens-panel {
    border: 1px solid #1f2937;
    border-radius: 0.75rem;
    padding: 0.85rem;
    background: #0f172a;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    overflow: auto;
  }

  .screens-panel h2 {
    margin: 0;
    font-size: 1rem;
    color: #f8fafc;
  }

  .screens-panel .help {
    margin: 0.35rem 0 0;
    color: #94a3b8;
    font-size: 0.84rem;
  }

  .empty-state {
    border: 1px dashed #334155;
    border-radius: 0.6rem;
    padding: 0.7rem;
    background: #0b1220;
    color: #cbd5e1;
  }

  .empty-state .title {
    margin: 0;
    color: #f8fafc;
    font-weight: 600;
  }

  .empty-state p {
    margin: 0.35rem 0 0;
  }

  .screen-list {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 0.6rem;
  }

  .screen-list li {
    border: 1px solid #334155;
    border-radius: 0.55rem;
    background: #111827;
    padding: 0.6rem;
    display: grid;
    gap: 0.55rem;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
  }

  .name-block,
  .bottom-row {
    flex: 1;
    display: grid;
    gap: 0.3rem;
  }

  label {
    color: #94a3b8;
    font-size: 0.76rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  input,
  select {
    border: 1px solid #334155;
    border-radius: 0.45rem;
    background: #0f172a;
    color: #e2e8f0;
    font: inherit;
    font-size: 0.85rem;
    padding: 0.38rem 0.5rem;
  }

  .status-block {
    min-width: 105px;
    display: grid;
    gap: 0.2rem;
    justify-items: end;
  }

  .status {
    border-radius: 999px;
    padding: 0.15rem 0.55rem;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    border: 1px solid transparent;
  }

  .status.online {
    color: #86efac;
    background: #052e16;
    border-color: #166534;
  }

  .status.offline {
    color: #fca5a5;
    background: #450a0a;
    border-color: #991b1b;
  }

  .status-block small {
    color: #64748b;
    font-size: 0.72rem;
    word-break: break-all;
  }

  .template-help {
    color: #94a3b8;
    font-size: 0.75rem;
    line-height: 1.35;
  }

  .template-preview {
    margin-top: 0.3rem;
    border: 1px solid #1f2937;
    border-radius: 0.45rem;
    overflow: hidden;
    min-height: 58px;
    background: #020617;
  }

  .template-preview :global(*) {
    max-width: 100%;
  }
</style>
