<script lang="ts">
  import { createOnboardingState } from "./onboarding.svelte";
  import type { ScreenSummary, ServiceSummary } from "$lib/types";

  interface Props {
    currentService?: ServiceSummary | null;
    currentLiveServiceId?: string | null;
    screens?: ScreenSummary[];
    isLive?: boolean;
    hasHydratedState?: boolean;
  }

  let {
    currentService = null,
    currentLiveServiceId = null,
    screens = [],
    isLive = false,
    hasHydratedState = true
  }: Props = $props();

  const onboarding = createOnboardingState({
    getCurrentService: () => currentService,
    getCurrentLiveServiceId: () => currentLiveServiceId,
    getScreens: () => screens,
    getIsLive: () => isLive,
    getHasHydratedState: () => hasHydratedState,
    onCreateService: async () => null,
    onGoLive: () => undefined
  });
</script>

<p data-testid="visible">{onboarding.visible ? "true" : "false"}</p>
<p data-testid="dismissed">{onboarding.dismissed ? "true" : "false"}</p>

{#each onboarding.steps as step (step.id)}
  <article
    data-testid={`step-${step.id}`}
    data-completed={step.completed ? "true" : "false"}
    data-disabled={step.disabled ? "true" : "false"}
  >
    <h2>{step.label}</h2>
    <p>{step.description}</p>
  </article>
{/each}

<button type="button" data-testid="dismiss" onclick={() => onboarding.dismiss()}>Dismiss</button>
