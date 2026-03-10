<script lang="ts">
  import type { ConfirmationState } from "$lib/state/confirmation.svelte";

  interface Props {
    state: ConfirmationState;
  }

  let { state }: Props = $props();
</script>

{#if state.copy}
  <div
    class="confirm-overlay"
    role="presentation"
    tabindex="-1"
    onkeydown={(event) => {
      if (event.key === "Escape") {
        state.dismiss();
      }
    }}
    onclick={(event) => {
      if (event.currentTarget === event.target) {
        state.dismiss();
      }
    }}
  >
    <div class="confirm-dialog" role="dialog" aria-modal="true" aria-label={state.copy.title}>
      <h2>{state.copy.title}</h2>
      <p>{state.copy.message}</p>
      <div class="confirm-actions">
        <button type="button" class="cancel" onclick={state.dismiss}>Cancel</button>
        <button type="button" class="confirm" onclick={() => void state.confirm()}>{state.copy.confirmLabel}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .confirm-overlay {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.7);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
    z-index: 40;
  }

  .confirm-dialog {
    width: min(430px, 100%);
    border: 1px solid #334155;
    border-radius: 0.75rem;
    background: #0f172a;
    box-shadow: 0 24px 48px rgba(2, 6, 23, 0.45);
    padding: 1rem;
  }

  .confirm-dialog h2 {
    margin: 0;
    font-size: 1rem;
    color: #f8fafc;
  }

  .confirm-dialog p {
    margin: 0.7rem 0 0;
    color: #cbd5e1;
    font-size: 0.86rem;
  }

  .confirm-actions {
    margin-top: 0.9rem;
    display: flex;
    justify-content: flex-end;
    gap: 0.45rem;
  }

  .confirm-actions button {
    border-radius: 0.45rem;
    font: inherit;
    font-size: 0.8rem;
    font-weight: 600;
    padding: 0.35rem 0.62rem;
    cursor: pointer;
  }

  .confirm-actions button.cancel {
    border: 1px solid #334155;
    background: #1e293b;
    color: #e2e8f0;
  }

  .confirm-actions button.confirm {
    border: 1px solid #7f1d1d;
    background: #991b1b;
    color: #fee2e2;
  }
</style>
