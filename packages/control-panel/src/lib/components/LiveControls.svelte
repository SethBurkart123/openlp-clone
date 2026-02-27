<script lang="ts">
  interface Props {
    hasServiceItems: boolean;
    isConnected: boolean;
    isBlanked?: boolean;
    onGoLive?: () => void;
    onPrevious?: () => void;
    onNext?: () => void;
    onBlank?: () => void;
  }

  let {
    hasServiceItems,
    isConnected,
    isBlanked = false,
    onGoLive,
    onPrevious,
    onNext,
    onBlank
  }: Props = $props();

  const canGoLive = $derived.by(() => hasServiceItems && isConnected);
  const canNavigate = $derived.by(() => hasServiceItems && isConnected);
</script>

<section class="region" aria-label="Live controls panel">
  <header>
    <h2>Live Controls</h2>
    <p class="help">Operate the live output stream.</p>
  </header>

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

  .controls-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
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
