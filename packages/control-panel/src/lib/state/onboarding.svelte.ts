import type { ControlLiveState, ServiceSummary, ScreenSummary } from "$lib/types";

export const onboardingCompletionStorageKey = "worship-presenter.onboarding-complete";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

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
  getCurrentLiveServiceId?: () => string | null | undefined;
  getScreens: () => ScreenSummary[];
  getIsLive: () => boolean;
  getLiveState?: () => Pick<ControlLiveState, "state" | "currentServiceId"> | null;
  getHasHydratedState?: () => boolean;
  onCreateService: () => Promise<unknown>;
  onGoLive: () => void;
  storage?: StorageLike | null;
}

export interface OnboardingState {
  readonly visible: boolean;
  readonly dismissed: boolean;
  readonly steps: OnboardingStep[];
  dismiss: () => void;
}

const resolveStorage = (storage?: StorageLike | null): StorageLike | null => {
  if (storage !== undefined) {
    return storage;
  }

  return typeof localStorage === "undefined" ? null : localStorage;
};

const readPersistedCompletion = (storage: StorageLike | null): boolean => {
  try {
    return storage?.getItem(onboardingCompletionStorageKey) === "true";
  } catch {
    return false;
  }
};

const persistCompletion = (storage: StorageLike | null, value: boolean) => {
  try {
    storage?.setItem(onboardingCompletionStorageKey, value ? "true" : "false");
  } catch {
    // Ignore storage failures and keep runtime behavior working.
  }
};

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
  const getCurrentLiveServiceId = options.getCurrentLiveServiceId ?? (() => null);
  const getLiveState = options.getLiveState ?? (() => null);
  const getHasHydratedState = options.getHasHydratedState ?? (() => true);
  const storage = resolveStorage(options.storage);

  const liveState = $derived(getLiveState());
  let dismissed = $state(false);
  let hasPersistedCompletion = $state(readPersistedCompletion(storage));

  const hasService = $derived(
    getCurrentService() !== null || Boolean(liveState?.currentServiceId?.trim()) || Boolean(getCurrentLiveServiceId()?.trim())
  );
  const hasScreens = $derived(getScreens().some((s) => s.connectionStatus === "online"));
  const isLive = $derived(liveState?.state === "live" || getIsLive());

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
  const shouldHoldHidden = $derived(hasPersistedCompletion && !getHasHydratedState());

  const visible = $derived(!dismissed && !allComplete && !shouldHoldHidden);

  $effect(() => {
    if (allComplete) {
      if (!hasPersistedCompletion) {
        hasPersistedCompletion = true;
      }

      persistCompletion(storage, true);
      return;
    }

    if (hasPersistedCompletion && getHasHydratedState()) {
      hasPersistedCompletion = false;
      persistCompletion(storage, false);
    }
  });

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
