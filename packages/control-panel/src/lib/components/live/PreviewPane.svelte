<script lang="ts">
  import type { ControlLiveState } from "$lib/types";

  interface Props {
    liveState: ControlLiveState;
  }

  let { liveState }: Props = $props();

  const previewText = $derived.by(() => {
    const slide = liveState.slide;

    if (!slide) {
      return null;
    }

    if (typeof slide === "string") {
      return slide;
    }

    if (typeof slide !== "object") {
      return String(slide);
    }

    const maybeRecord = slide as Record<string, unknown>;

    const textCandidate = maybeRecord.text;
    if (typeof textCandidate === "string" && textCandidate.trim().length > 0) {
      return textCandidate;
    }

    const titleCandidate = maybeRecord.title;
    if (typeof titleCandidate === "string" && titleCandidate.trim().length > 0) {
      return titleCandidate;
    }

    const contentCandidate = maybeRecord.content;
    if (typeof contentCandidate === "string" && contentCandidate.trim().length > 0) {
      return contentCandidate;
    }

    return JSON.stringify(slide, null, 2);
  });
</script>

<section class="region" aria-label="Preview pane">
  <header>
    <h2>Preview Pane</h2>
    <p class="help">Shows the currently selected or live slide.</p>
  </header>

  {#if liveState.blanked}
    <div class="empty-state">
      <p class="title">Output is currently blanked.</p>
      <p>Toggle Blank off to return to the active slide.</p>
    </div>
  {:else if liveState.state !== "live" || !previewText}
    <div class="empty-state">
      <p class="title">Nothing is live yet.</p>
      <p>When you go live, slide preview appears here for quick confirmation.</p>
    </div>
  {:else}
    <div class="preview-card">
      <p>{previewText}</p>
    </div>
  {/if}
</section>

<style>
  .region {
    border: 1px solid #1f2937;
    border-radius: 0.75rem;
    padding: 0.85rem;
    background: #0f172a;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  h2 {
    margin: 0;
    font-size: 1rem;
    color: #f8fafc;
  }

  .help {
    margin: 0.35rem 0 0;
    color: #94a3b8;
    font-size: 0.85rem;
  }

  .empty-state {
    margin-top: 0.75rem;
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

  .preview-card {
    margin-top: 0.75rem;
    border: 1px solid #334155;
    border-radius: 0.75rem;
    padding: 1rem;
    min-height: 11rem;
    display: grid;
    place-items: center;
    text-align: center;
    background: radial-gradient(circle at center, #0b2446 0%, #0b1120 70%);
    color: #f8fafc;
  }

  .preview-card p {
    margin: 0;
    font-size: 1.1rem;
    white-space: pre-wrap;
  }
</style>
