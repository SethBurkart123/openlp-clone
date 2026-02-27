<script lang="ts">
  import { TransitionType } from "@worship-presenter/core";

  interface Props {
    hasServiceItems: boolean;
    isConnected: boolean;
    isBlanked?: boolean;
    transitionType?: TransitionType;
    transitionUpdating?: boolean;
    mediaIsLive?: boolean;
    mediaPlaybackState?: "playing" | "paused" | "stopped";
    mediaPlaybackUpdating?: boolean;
    onTransitionChange?: (transitionType: TransitionType) => void;
    onGoLive?: () => void;
    onPrevious?: () => void;
    onNext?: () => void;
    onBlank?: () => void;
    onMediaPlay?: () => void;
    onMediaPause?: () => void;
    onMediaStop?: () => void;
  }

  let {
    hasServiceItems,
    isConnected,
    isBlanked = false,
    transitionType = TransitionType.Fade,
    transitionUpdating = false,
    mediaIsLive = false,
    mediaPlaybackState = "stopped",
    mediaPlaybackUpdating = false,
    onTransitionChange,
    onGoLive,
    onPrevious,
    onNext,
    onBlank,
    onMediaPlay,
    onMediaPause,
    onMediaStop
  }: Props = $props();

  const canGoLive = $derived.by(() => hasServiceItems && isConnected);
  const canNavigate = $derived.by(() => hasServiceItems && isConnected);
  const canControlMedia = $derived.by(() => mediaIsLive && isConnected && !mediaPlaybackUpdating);
  const transitionOptions = [
    { value: "fade", label: "Fade" },
    { value: "cut", label: "Cut" },
    { value: "slide-left", label: "Slide Left" },
    { value: "slide-right", label: "Slide Right" }
  ] as const;
</script>

<section class="region" aria-label="Live controls panel">
  <header>
    <h2>Live Controls</h2>
    <p class="help">Operate the live output stream.</p>
  </header>

  <div class="transition-row">
    <label for="transition-select">Transition</label>
    <select
      id="transition-select"
      value={transitionType}
      disabled={!isConnected || transitionUpdating}
      onchange={(event) => {
        const value = (event.currentTarget as HTMLSelectElement).value;

        if (
          value === TransitionType.Cut ||
          value === TransitionType.Fade ||
          value === TransitionType.SlideLeft ||
          value === TransitionType.SlideRight
        ) {
          onTransitionChange?.(value);
        }
      }}
    >
      {#each transitionOptions as option}
        <option value={option.value}>{option.label}</option>
      {/each}
    </select>
  </div>

  <div class="controls-row">
    <button type="button" disabled={!canGoLive} onclick={() => onGoLive?.()}>Go Live</button>
    <button type="button" disabled={!canNavigate} onclick={() => onPrevious?.()}>Previous</button>
    <button type="button" disabled={!canNavigate} onclick={() => onNext?.()}>Next</button>
    <button
      type="button"
      class:blanked={isBlanked}
      disabled={!canNavigate}
      onclick={() => onBlank?.()}
    >
      {isBlanked ? "Unblank" : "Blank"}
    </button>
  </div>

  {#if mediaIsLive}
    <div class="media-controls" role="group" aria-label="Media playback controls">
      <p class="media-label">Media Transport</p>
      <div class="controls-row">
        <button
          type="button"
          class:active={mediaPlaybackState === "playing"}
          disabled={!canControlMedia}
          onclick={() => onMediaPlay?.()}
        >
          Play
        </button>
        <button
          type="button"
          class:active={mediaPlaybackState === "paused"}
          disabled={!canControlMedia}
          onclick={() => onMediaPause?.()}
        >
          Pause
        </button>
        <button
          type="button"
          class:active={mediaPlaybackState === "stopped"}
          disabled={!canControlMedia}
          onclick={() => onMediaStop?.()}
        >
          Stop
        </button>
      </div>
    </div>
  {/if}

  {#if !hasServiceItems}
    <p class="hint">Add at least one item to the service before going live.</p>
  {:else if !isConnected}
    <p class="hint">Waiting for WebSocket connection before sending live commands.</p>
  {/if}
</section>

<style>
  .region {
    border: 1px solid #1f2937;
    border-radius: 0.75rem;
    padding: 0.85rem;
    background: #0f172a;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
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

  .transition-row {
    display: flex;
    align-items: center;
    gap: 0.55rem;
  }

  .transition-row label {
    color: #cbd5e1;
    font-size: 0.85rem;
  }

  .transition-row select {
    border: 1px solid #334155;
    border-radius: 0.5rem;
    background: #1e293b;
    color: #f8fafc;
    font: inherit;
    font-size: 0.85rem;
    padding: 0.35rem 0.6rem;
  }

  .transition-row select:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .controls-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .media-controls {
    margin-top: 0.45rem;
    border-top: 1px solid #1f2937;
    padding-top: 0.55rem;
    display: grid;
    gap: 0.45rem;
  }

  .media-label {
    margin: 0;
    color: #cbd5e1;
    font-size: 0.8rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  button {
    border: 1px solid #334155;
    border-radius: 0.5rem;
    background: #1e293b;
    color: #f8fafc;
    font: inherit;
    padding: 0.45rem 0.8rem;
    cursor: pointer;
  }

  button.active {
    background: #0ea5e9;
    border-color: #0284c7;
    color: #082f49;
    font-weight: 700;
  }

  button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  button:first-child {
    background: #16a34a;
    border-color: #15803d;
    color: #052e16;
    font-weight: 600;
  }

  button.blanked {
    background: #f59e0b;
    border-color: #d97706;
    color: #1f1300;
    font-weight: 700;
  }

  .hint {
    margin: 0;
    color: #cbd5e1;
    font-size: 0.85rem;
  }
</style>
