import { describe, expect, test, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/svelte";
import OnboardingChecklist from "./OnboardingChecklist.svelte";
import type { OnboardingState, OnboardingStep } from "$lib/state/onboarding.svelte";

const makeSteps = (overrides: Partial<Record<string, Partial<OnboardingStep>>> = {}): OnboardingStep[] => [
  {
    id: "create-service",
    label: "Create a Service",
    description: "Start by creating a service to organize your worship content.",
    completed: false,
    disabled: false,
    ...overrides["create-service"]
  },
  {
    id: "connect-display",
    label: "Connect a Display",
    description: "Open the display URL on a projector or second screen.",
    completed: false,
    disabled: false,
    ...overrides["connect-display"]
  },
  {
    id: "go-live",
    label: "Go Live",
    description: "Send your service content to the connected display.",
    completed: false,
    disabled: true,
    ...overrides["go-live"]
  }
];

const makeState = (overrides: Partial<OnboardingState> = {}): OnboardingState => ({
  visible: true,
  dismissed: false,
  steps: makeSteps(),
  dismiss: vi.fn(),
  ...overrides
});

describe("OnboardingChecklist", () => {
  test("renders checklist when visible", () => {
    render(OnboardingChecklist, {
      props: { onboarding: makeState() }
    });

    expect(screen.getByRole("region", { name: "Getting started checklist" })).toBeInTheDocument();
    expect(screen.getByText("Getting Started")).toBeInTheDocument();
    expect(screen.getByText("Complete these steps to start presenting.")).toBeInTheDocument();
  });

  test("does not render when not visible", () => {
    render(OnboardingChecklist, {
      props: { onboarding: makeState({ visible: false }) }
    });

    expect(screen.queryByRole("region", { name: "Getting started checklist" })).not.toBeInTheDocument();
  });

  test("renders all three step labels", () => {
    render(OnboardingChecklist, {
      props: { onboarding: makeState() }
    });

    expect(screen.getByRole("button", { name: "Create a Service" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect a Display" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go Live" })).toBeInTheDocument();
  });

  test("shows checkmark for completed steps", () => {
    const steps = makeSteps({ "create-service": { completed: true } });
    render(OnboardingChecklist, {
      props: { onboarding: makeState({ steps }) }
    });

    expect(screen.getByText("✓")).toBeInTheDocument();
  });

  test("disables go-live step button when disabled", () => {
    render(OnboardingChecklist, {
      props: { onboarding: makeState() }
    });

    const goLiveButton = screen.getByRole("button", { name: "Go Live" });
    expect(goLiveButton).toBeDisabled();
  });

  test("dismiss button calls onboarding.dismiss", async () => {
    const onboarding = makeState();
    render(OnboardingChecklist, {
      props: { onboarding }
    });

    const dismissButton = screen.getByRole("button", { name: "Dismiss onboarding checklist" });
    await fireEvent.click(dismissButton);

    expect(onboarding.dismiss).toHaveBeenCalled();
  });

  test("expanding create-service step shows action button", async () => {
    const onCreateService = vi.fn();
    render(OnboardingChecklist, {
      props: { onboarding: makeState(), onCreateService }
    });

    const stepButton = screen.getByRole("button", { name: "Create a Service" });
    await fireEvent.click(stepButton);

    expect(screen.getByRole("button", { name: /Create Service/i })).toBeInTheDocument();
  });

  test("clicking create service action calls onCreateService", async () => {
    const onCreateService = vi.fn();
    render(OnboardingChecklist, {
      props: { onboarding: makeState(), onCreateService }
    });

    const stepButton = screen.getByRole("button", { name: "Create a Service" });
    await fireEvent.click(stepButton);

    const actionButton = screen.getByRole("button", { name: /Create Service/i });
    await fireEvent.click(actionButton);

    expect(onCreateService).toHaveBeenCalled();
  });

  test("expanding connect-display step shows connection info", async () => {
    render(OnboardingChecklist, {
      props: { onboarding: makeState() }
    });

    const stepButton = screen.getByRole("button", { name: "Connect a Display" });
    await fireEvent.click(stepButton);

    // DisplayConnectionInfo renders a URL and copy/open buttons
    expect(screen.getByRole("button", { name: "Copy display URL" })).toBeInTheDocument();
  });

  test("expanding go-live step shows action when not disabled", async () => {
    const steps = makeSteps({
      "create-service": { completed: true },
      "connect-display": { completed: true },
      "go-live": { disabled: false }
    });

    const onGoLive = vi.fn();
    render(OnboardingChecklist, {
      props: { onboarding: makeState({ steps }), onGoLive }
    });

    const stepButton = screen.getByRole("button", { name: "Go Live" });
    await fireEvent.click(stepButton);

    // The action button is inside step-content; find it by its CSS class
    const actionButtons = screen.getAllByRole("button", { name: /Go Live/i });
    // The second one is the action button (first is the step header)
    const actionButton = actionButtons[1]!;
    await fireEvent.click(actionButton);

    expect(onGoLive).toHaveBeenCalled();
  });

  test("does not show step content for completed steps", async () => {
    const steps = makeSteps({ "create-service": { completed: true } });
    render(OnboardingChecklist, {
      props: { onboarding: makeState({ steps }) }
    });

    const stepButton = screen.getByRole("button", { name: "Create a Service" });
    await fireEvent.click(stepButton);

    // Should not show the action button since step is completed
    expect(screen.queryByText("Start by creating a service to organize your worship content.")).not.toBeInTheDocument();
  });

  test("collapsing an expanded step hides content", async () => {
    render(OnboardingChecklist, {
      props: { onboarding: makeState() }
    });

    const stepButton = screen.getByRole("button", { name: "Create a Service" });

    // Expand
    await fireEvent.click(stepButton);
    expect(screen.getByText("Start by creating a service to organize your worship content.")).toBeInTheDocument();

    // Collapse
    await fireEvent.click(stepButton);
    expect(screen.queryByText("Start by creating a service to organize your worship content.")).not.toBeInTheDocument();
  });
});
