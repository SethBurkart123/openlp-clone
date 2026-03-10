<script lang="ts">
  import type { OnboardingState, OnboardingStepId } from "$lib/state/onboarding.svelte";
  import DisplayConnectionInfo from "$lib/components/screens/DisplayConnectionInfo.svelte";

  interface Props {
    onboarding: OnboardingState;
    onCreateService?: () => void;
    onGoLive?: () => void;
  }

  let { onboarding, onCreateService, onGoLive }: Props = $props();

  let expandedStepId = $state<OnboardingStepId | null>(null);

  const toggleStep = (stepId: OnboardingStepId) => {
    expandedStepId = expandedStepId === stepId ? null : stepId;
  };

  const handleStepAction = (stepId: OnboardingStepId) => {
    if (stepId === "create-service") {
      onCreateService?.();
    } else if (stepId === "go-live") {
      onGoLive?.();
    }
  };
</script>

{#if onboarding.visible}
  <div class="onboarding-checklist" role="region" aria-label="Getting started checklist">
    <div class="checklist-header">
      <div class="header-text">
        <h2>Getting Started</h2>
        <p>Complete these steps to start presenting.</p>
      </div>
      <button
        type="button"
        class="dismiss-button"
        onclick={() => onboarding.dismiss()}
        aria-label="Dismiss onboarding checklist"
      >
        ✕
      </button>
    </div>

    <ol class="steps" role="list">
      {#each onboarding.steps as step (step.id)}
        <li
          class="step"
          class:completed={step.completed}
          class:disabled={step.disabled}
          class:expanded={expandedStepId === step.id}
        >
          <button
            type="button"
            class="step-header"
            onclick={() => toggleStep(step.id)}
            disabled={step.disabled}
            aria-expanded={expandedStepId === step.id}
            aria-label={step.label}
          >
            <span class="step-indicator" aria-hidden="true">
              {#if step.completed}
                <span class="checkmark">✓</span>
              {:else}
                <span class="circle"></span>
              {/if}
            </span>
            <span class="step-label">{step.label}</span>
          </button>

          {#if expandedStepId === step.id && !step.completed}
            <div class="step-content">
              <p class="step-description">{step.description}</p>

              {#if step.id === "create-service"}
                <button
                  type="button"
                  class="step-action-button"
                  onclick={() => handleStepAction("create-service")}
                >
                  Create Service
                </button>
              {:else if step.id === "connect-display"}
                <DisplayConnectionInfo compact />
              {:else if step.id === "go-live"}
                <p class="step-hint">Add content to your service, then click the button below.</p>
                <button
                  type="button"
                  class="step-action-button"
                  onclick={() => handleStepAction("go-live")}
                  disabled={step.disabled}
                >
                  Go Live
                </button>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ol>
  </div>
{/if}

<style>
  .onboarding-checklist {
    border: 1px solid #1e40af;
    border-radius: 0.75rem;
    background: linear-gradient(135deg, #0c1a3a 0%, #0f172a 100%);
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .checklist-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .header-text h2 {
    margin: 0;
    font-size: 1.05rem;
    color: #f8fafc;
  }

  .header-text p {
    margin: 0.25rem 0 0;
    color: #94a3b8;
    font-size: 0.84rem;
  }

  .dismiss-button {
    background: none;
    border: 1px solid #334155;
    border-radius: 0.35rem;
    color: #64748b;
    cursor: pointer;
    font-size: 0.85rem;
    padding: 0.2rem 0.45rem;
    line-height: 1;
    transition: color 150ms ease, border-color 150ms ease;
  }

  .dismiss-button:hover {
    color: #cbd5e1;
    border-color: #64748b;
  }

  .steps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .step {
    border: 1px solid #1f2937;
    border-radius: 0.55rem;
    background: #111827;
    overflow: hidden;
    transition: border-color 150ms ease;
  }

  .step.completed {
    border-color: #166534;
    background: #052e16;
  }

  .step.disabled {
    opacity: 0.5;
  }

  .step.expanded {
    border-color: #1e40af;
  }

  .step-header {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    width: 100%;
    padding: 0.6rem 0.75rem;
    background: none;
    border: none;
    color: #e2e8f0;
    font: inherit;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
    text-align: left;
    transition: background-color 150ms ease;
  }

  .step-header:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.03);
  }

  .step-header:disabled {
    cursor: not-allowed;
  }

  .step-indicator {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.4rem;
    height: 1.4rem;
  }

  .checkmark {
    color: #86efac;
    font-size: 1rem;
    font-weight: 700;
  }

  .circle {
    display: inline-block;
    width: 1rem;
    height: 1rem;
    border: 2px solid #475569;
    border-radius: 50%;
  }

  .step.completed .step-label {
    color: #86efac;
    text-decoration: line-through;
    text-decoration-color: #166534;
  }

  .step-content {
    padding: 0 0.75rem 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .step-description {
    margin: 0;
    color: #94a3b8;
    font-size: 0.84rem;
    line-height: 1.4;
  }

  .step-hint {
    margin: 0;
    color: #94a3b8;
    font-size: 0.82rem;
    line-height: 1.4;
  }

  .step-action-button {
    align-self: flex-start;
    background: #1d4ed8;
    color: #f0f9ff;
    border: 1px solid #2563eb;
    border-radius: 0.45rem;
    padding: 0.4rem 0.75rem;
    font: inherit;
    font-size: 0.84rem;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 150ms ease;
  }

  .step-action-button:hover:not(:disabled) {
    background: #2563eb;
  }

  .step-action-button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>
