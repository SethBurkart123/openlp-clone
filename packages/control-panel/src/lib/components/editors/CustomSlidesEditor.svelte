<script lang="ts">
  interface EditableSlide {
    id: string;
    text: string;
  }

  interface EditorValue {
    title: string;
    slides: Array<{ text: string }>;
  }

  interface Props {
    title: string;
    slides: EditableSlide[];
    isSaving?: boolean;
    saveLabel?: string;
    onTitleChange?: (value: string) => void;
    onSlideTextChange?: (slideId: string, value: string) => void;
    onAddSlide?: () => void;
    onRemoveSlide?: (slideId: string) => void;
    onMoveSlide?: (slideId: string, direction: "up" | "down") => void;
    onCancel?: () => void;
    onSave?: () => void;
  }

  let {
    title,
    slides,
    isSaving = false,
    saveLabel = "Save",
    onTitleChange,
    onSlideTextChange,
    onAddSlide,
    onRemoveSlide,
    onMoveSlide,
    onCancel,
    onSave
  }: Props = $props();

  const canSave = $derived.by(() => {
    if (isSaving) {
      return false;
    }

    if (title.trim().length === 0) {
      return false;
    }

    if (slides.length === 0) {
      return false;
    }

    return slides.every((slide) => slide.text.trim().length > 0);
  });
</script>

<section class="editor" aria-label="Custom slides editor">
  <header>
    <h2>Custom Slides Editor</h2>
    <p>Create and arrange multiple slides in a single set.</p>
  </header>

  <label class="field">
    <span>Title</span>
    <input
      aria-label="Slide set title"
      type="text"
      value={title}
      placeholder="e.g. Welcome"
      oninput={(event) => onTitleChange?.((event.currentTarget as HTMLInputElement).value)}
    />
  </label>

  <div class="slides-header">
    <h3>Slides</h3>
    <button type="button" onclick={() => onAddSlide?.()}>Add Slide</button>
  </div>

  {#if slides.length === 0}
    <p class="empty">Add a slide to begin building this set.</p>
  {:else}
    <ol class="slides-list">
      {#each slides as slide, index (slide.id)}
        <li>
          <div class="slide-meta">
            <strong>Slide {index + 1}</strong>
            <div class="actions">
              <button
                type="button"
                aria-label={`Move slide ${index + 1} up`}
                disabled={index === 0}
                onclick={() => onMoveSlide?.(slide.id, "up")}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={`Move slide ${index + 1} down`}
                disabled={index === slides.length - 1}
                onclick={() => onMoveSlide?.(slide.id, "down")}
              >
                ↓
              </button>
              <button
                type="button"
                class="danger"
                aria-label={`Remove slide ${index + 1}`}
                onclick={() => onRemoveSlide?.(slide.id)}
              >
                Remove
              </button>
            </div>
          </div>

          <textarea
            aria-label={`Slide ${index + 1} text`}
            rows={4}
            value={slide.text}
            placeholder="Enter slide text"
            oninput={(event) => onSlideTextChange?.(slide.id, (event.currentTarget as HTMLTextAreaElement).value)}
          ></textarea>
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

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    color: #cbd5e1;
    font-size: 0.85rem;
  }

  input,
  textarea {
    width: 100%;
    border: 1px solid #334155;
    border-radius: 0.45rem;
    background: #111827;
    color: #f8fafc;
    font: inherit;
    padding: 0.5rem 0.6rem;
  }

  textarea {
    resize: vertical;
    min-height: 5.5rem;
    white-space: pre-wrap;
  }

  .slides-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .slides-header h3 {
    margin: 0;
    color: #f8fafc;
    font-size: 0.95rem;
  }

  .empty {
    margin: 0;
    color: #94a3b8;
    font-size: 0.85rem;
  }

  .slides-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.65rem;
    max-height: 18rem;
    overflow: auto;
  }

  .slides-list li {
    border: 1px solid #334155;
    border-radius: 0.55rem;
    padding: 0.55rem;
    background: #0f172a;
  }

  .slide-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.45rem;
    margin-bottom: 0.45rem;
  }

  .slide-meta strong {
    color: #f8fafc;
    font-size: 0.85rem;
  }

  .actions {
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
</style>
