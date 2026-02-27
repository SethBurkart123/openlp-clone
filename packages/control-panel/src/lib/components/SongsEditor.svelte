<script lang="ts">
  const SONG_SECTION_TYPES = [
    "verse",
    "chorus",
    "bridge",
    "pre-chorus",
    "tag",
    "intro",
    "outro"
  ] as const;

  type SongSectionType = (typeof SONG_SECTION_TYPES)[number];

  interface EditableSongSection {
    id: string;
    type: SongSectionType;
    label: string;
    lyrics: string;
  }

  interface Props {
    title: string;
    author: string;
    songKey: string;
    copyright: string;
    sections: EditableSongSection[];
    isSaving?: boolean;
    saveLabel?: string;
    onTitleChange?: (value: string) => void;
    onAuthorChange?: (value: string) => void;
    onKeyChange?: (value: string) => void;
    onCopyrightChange?: (value: string) => void;
    onAddSection?: () => void;
    onSectionTypeChange?: (sectionId: string, value: SongSectionType) => void;
    onSectionLabelChange?: (sectionId: string, value: string) => void;
    onSectionLyricsChange?: (sectionId: string, value: string) => void;
    onMoveSection?: (sectionId: string, direction: "up" | "down") => void;
    onRemoveSection?: (sectionId: string) => void;
    onCancel?: () => void;
    onSave?: () => void;
  }

  let {
    title,
    author,
    songKey,
    copyright,
    sections,
    isSaving = false,
    saveLabel = "Save Song",
    onTitleChange,
    onAuthorChange,
    onKeyChange,
    onCopyrightChange,
    onAddSection,
    onSectionTypeChange,
    onSectionLabelChange,
    onSectionLyricsChange,
    onMoveSection,
    onRemoveSection,
    onCancel,
    onSave
  }: Props = $props();

  const canSave = $derived.by(() => {
    if (isSaving) {
      return false;
    }

    if (title.trim().length === 0 || sections.length === 0) {
      return false;
    }

    return sections.every((section) => section.label.trim().length > 0 && section.lyrics.trim().length > 0);
  });
</script>

<section class="editor" aria-label="Songs editor">
  <header>
    <h2>Song Editor</h2>
    <p>Create and arrange verse-structured songs.</p>
  </header>

  <div class="meta-grid">
    <label class="field">
      <span>Title</span>
      <input
        aria-label="Song title"
        type="text"
        value={title}
        placeholder="e.g. Amazing Grace"
        oninput={(event) => onTitleChange?.((event.currentTarget as HTMLInputElement).value)}
      />
    </label>

    <label class="field">
      <span>Author</span>
      <input
        aria-label="Song author"
        type="text"
        value={author}
        placeholder="e.g. John Newton"
        oninput={(event) => onAuthorChange?.((event.currentTarget as HTMLInputElement).value)}
      />
    </label>

    <label class="field">
      <span>Key</span>
      <input
        aria-label="Song key"
        type="text"
        value={songKey}
        placeholder="e.g. G"
        oninput={(event) => onKeyChange?.((event.currentTarget as HTMLInputElement).value)}
      />
    </label>

    <label class="field">
      <span>Copyright</span>
      <input
        aria-label="Song copyright"
        type="text"
        value={copyright}
        placeholder="Optional copyright"
        oninput={(event) => onCopyrightChange?.((event.currentTarget as HTMLInputElement).value)}
      />
    </label>
  </div>

  <div class="sections-header">
    <h3>Sections</h3>
    <button type="button" onclick={() => onAddSection?.()}>Add Section</button>
  </div>

  {#if sections.length === 0}
    <p class="empty">Add a section to start building this song.</p>
  {:else}
    <ol class="sections-list">
      {#each sections as section, index (section.id)}
        <li>
          <div class="section-toolbar">
            <strong>Section {index + 1}</strong>

            <div class="section-actions">
              <button
                type="button"
                aria-label={`Move section ${index + 1} up`}
                disabled={index === 0}
                onclick={() => onMoveSection?.(section.id, "up")}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={`Move section ${index + 1} down`}
                disabled={index === sections.length - 1}
                onclick={() => onMoveSection?.(section.id, "down")}
              >
                ↓
              </button>
              <button
                type="button"
                class="danger"
                aria-label={`Remove section ${index + 1}`}
                onclick={() => onRemoveSection?.(section.id)}
              >
                Remove
              </button>
            </div>
          </div>

          <div class="section-meta-grid">
            <label class="field">
              <span>Type</span>
              <select
                aria-label={`Section ${index + 1} type`}
                value={section.type}
                onchange={(event) =>
                  onSectionTypeChange?.(section.id, (event.currentTarget as HTMLSelectElement).value as SongSectionType)}
              >
                {#each SONG_SECTION_TYPES as sectionType}
                  <option value={sectionType}>{sectionType}</option>
                {/each}
              </select>
            </label>

            <label class="field">
              <span>Label</span>
              <input
                aria-label={`Section ${index + 1} label`}
                type="text"
                value={section.label}
                placeholder="e.g. Verse 1"
                oninput={(event) => onSectionLabelChange?.(section.id, (event.currentTarget as HTMLInputElement).value)}
              />
            </label>
          </div>

          <label class="field">
            <span>Lyrics</span>
            <textarea
              aria-label={`Section ${index + 1} lyrics`}
              rows={5}
              value={section.lyrics}
              placeholder="Enter section lyrics"
              oninput={(event) => onSectionLyricsChange?.(section.id, (event.currentTarget as HTMLTextAreaElement).value)}
            ></textarea>
          </label>
        </li>
      {/each}
    </ol>
  {/if}

  <footer>
    <button type="button" onclick={() => onCancel?.()}>Cancel</button>
    <button type="button" class="primary" disabled={!canSave} onclick={() => onSave?.()}>
      {isSaving ? "Saving..." : saveLabel}
    </button>
  </footer>
</section>

<style>
  .editor {
    border: 1px solid #334155;
    border-radius: 0.75rem;
    padding: 0.9rem;
    background: #0b1220;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  h2 {
    margin: 0;
    font-size: 1rem;
    color: #f8fafc;
  }

  p {
    margin: 0.3rem 0 0;
    color: #94a3b8;
    font-size: 0.85rem;
  }

  .meta-grid,
  .section-meta-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.5rem;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    color: #cbd5e1;
    font-size: 0.82rem;
  }

  input,
  select,
  textarea {
    width: 100%;
    border: 1px solid #334155;
    border-radius: 0.45rem;
    background: #111827;
    color: #f8fafc;
    font: inherit;
    padding: 0.45rem 0.55rem;
  }

  textarea {
    resize: vertical;
    min-height: 6rem;
    white-space: pre-wrap;
  }

  .sections-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .sections-header h3 {
    margin: 0;
    color: #f8fafc;
    font-size: 0.95rem;
  }

  .empty {
    margin: 0;
    color: #94a3b8;
    font-size: 0.85rem;
  }

  .sections-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.65rem;
    max-height: 22rem;
    overflow: auto;
  }

  .sections-list li {
    border: 1px solid #334155;
    border-radius: 0.55rem;
    padding: 0.6rem;
    background: #0f172a;
    display: grid;
    gap: 0.55rem;
  }

  .section-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.45rem;
  }

  .section-toolbar strong {
    color: #f8fafc;
    font-size: 0.85rem;
  }

  .section-actions {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  button {
    border: 1px solid #334155;
    border-radius: 0.4rem;
    background: #1f2937;
    color: #e2e8f0;
    font: inherit;
    font-size: 0.75rem;
    padding: 0.3rem 0.5rem;
    cursor: pointer;
  }

  button:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  button.danger {
    border-color: #7f1d1d;
    background: #991b1b;
    color: #fee2e2;
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: 0.45rem;
  }

  button.primary {
    border-color: #1d4ed8;
    background: #2563eb;
    color: #eff6ff;
    font-weight: 600;
  }

  @media (max-width: 780px) {
    .meta-grid,
    .section-meta-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
