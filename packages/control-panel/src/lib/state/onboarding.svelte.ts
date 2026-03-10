import type { ServiceSummary, ScreenSummary } from "$lib/types";

export type OnboardingStepId = "create-service" | "connect-display" | "go-live";

export interface OnboardingStep {
  id: OnboardingStepId;
  label: string;
  description: string;
  completed: boolean;
  disabled: boolean;
}

export interface OnboardingStateOptions {
  getCurrentService: () => ServiceSummary | null;
  getScreens: () => ScreenSummary[];
  getIsLive: () => boolean;
  onCreateService: () => Promise<unknown>;
  onGoLive: () => void;
}

export interface OnboardingState {
  readonly visible: boolean;
  readonly dismissed: boolean;
  readonly steps: OnboardingStep[];
  dismiss: () => void;
}

/**
 * Manages the first-run onboarding checklist.
 *
 * The checklist is visible when a user is in a "fresh" state — no service,
 * no connected screens, and not yet live. Each step becomes completed as
 * the corresponding action is performed. The checklist auto-hides once all
 * steps are completed, or can be manually dismissed.
 */
export const createOnboardingState = (options: OnboardingStateOptions): OnboardingState => {
  const { getCurrentService, getScreens, getIsLive, onCreateService, onGoLive } = options;

  let dismissed = $state(false);

  const hasService = $derived(getCurrentService() !== null);
  const hasScreens = $derived(getScreens().some((s) => s.connectionStatus === "online"));
  const isLive = $derived(getIsLive());

  const steps = $derived<OnboardingStep[]>([
    {
      id: "create-service",
      label: "Create a Service",
      description: "Start by creating a service to organize your worship content.",
      completed: hasService,
      disabled: false
    },
    {
      id: "connect-display",
      label: "Connect a Display",
      description: "Open the display URL on a projector or second screen.",
      completed: hasScreens,
      disabled: false
    },
    {
      id: "go-live",
      label: "Go Live",
      description: "Send your service content to the connected display.",
      completed: isLive,
      disabled: !hasService || !hasScreens
    }
  ]);

  const allComplete = $derived(steps.every((step) => step.completed));

  const visible = $derived(!dismissed && !allComplete);

  return {
    get visible() {
      return visible;
    },
    get dismissed() {
      return dismissed;
    },
    get steps() {
      return steps;
    },
    dismiss: () => {
      dismissed = true;
    }
  };
};
