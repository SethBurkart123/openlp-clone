import { render, screen, fireEvent } from "@testing-library/svelte";
import { beforeEach, describe, expect, test } from "vitest";
import { onboardingCompletionStorageKey } from "./onboarding.svelte";
import OnboardingStateHarness from "./OnboardingStateHarness.svelte";
import type { ScreenSummary, ServiceSummary } from "$lib/types";

const makeScreen = (overrides: Partial<ScreenSummary> = {}): ScreenSummary => ({
  screenId: "s1",
  screenName: "Display 1",
  assignedTemplate: "main-projector",
  connectionStatus: "online",
  clientId: "c1",
  ...overrides
});

const makeService = (overrides: Partial<ServiceSummary> = {}): ServiceSummary => ({
  id: "svc-1",
  name: "Sunday Service",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...overrides
});

const renderHarness = (
  overrides: Partial<{
    currentService: ServiceSummary | null;
    currentLiveServiceId: string | null;
    screens: ScreenSummary[];
    isLive: boolean;
    hasHydratedState: boolean;
  }> = {}
) => {
  return render(OnboardingStateHarness, {
    props: {
      currentService: null,
      currentLiveServiceId: null,
      screens: [],
      isLive: false,
      hasHydratedState: true,
      ...overrides
    }
  });
};

const getStep = (id: "create-service" | "connect-display" | "go-live") => screen.getByTestId(`step-${id}`);

describe("createOnboardingState", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  test("is visible when no service, no screens, and not live", () => {
    renderHarness();

    expect(screen.getByTestId("visible")).toHaveTextContent("true");
    expect(screen.getByTestId("dismissed")).toHaveTextContent("false");
  });

  test("has three steps in correct order", () => {
    renderHarness();

    expect(getStep("create-service")).toBeInTheDocument();
    expect(getStep("connect-display")).toBeInTheDocument();
    expect(getStep("go-live")).toBeInTheDocument();
  });

  test("all steps start as not completed in fresh state", () => {
    renderHarness();

    expect(getStep("create-service")).toHaveAttribute("data-completed", "false");
    expect(getStep("connect-display")).toHaveAttribute("data-completed", "false");
    expect(getStep("go-live")).toHaveAttribute("data-completed", "false");
  });

  test("go-live step is disabled when no service or no screens", () => {
    renderHarness();

    expect(getStep("go-live")).toHaveAttribute("data-disabled", "true");
  });

  test("create-service step is never disabled", () => {
    renderHarness();

    expect(getStep("create-service")).toHaveAttribute("data-disabled", "false");
  });

  test("connect-display step is never disabled", () => {
    renderHarness();

    expect(getStep("connect-display")).toHaveAttribute("data-disabled", "false");
  });

  test("dismiss hides the checklist", async () => {
    renderHarness();

    expect(screen.getByTestId("visible")).toHaveTextContent("true");
    await fireEvent.click(screen.getByTestId("dismiss"));

    expect(screen.getByTestId("dismissed")).toHaveTextContent("true");
    expect(screen.getByTestId("visible")).toHaveTextContent("false");
  });

  test("create-service step label and description are set", () => {
    renderHarness();

    expect(getStep("create-service")).toHaveTextContent("Create a Service");
    expect(getStep("create-service")).toHaveTextContent("service");
  });

  test("connect-display step label and description are set", () => {
    renderHarness();

    expect(getStep("connect-display")).toHaveTextContent("Connect a Display");
    expect(getStep("connect-display")).toHaveTextContent("display");
  });

  test("go-live step label and description are set", () => {
    renderHarness();

    expect(getStep("go-live")).toHaveTextContent("Go Live");
    expect(getStep("go-live")).toHaveTextContent("display");
  });

  test("treats a hydrated live service id as completed service setup", () => {
    renderHarness({
      currentLiveServiceId: "service-1",
      isLive: true
    });

    expect(getStep("create-service")).toHaveAttribute("data-completed", "true");
  });

  test("keeps the checklist hidden during reload while persisted completion is being restored", () => {
    window.localStorage.setItem(onboardingCompletionStorageKey, "true");

    renderHarness({
      hasHydratedState: false
    });

    expect(screen.getByTestId("visible")).toHaveTextContent("false");
  });

  test("preserves hidden state after reload when the completed flow is still satisfied", () => {
    window.localStorage.setItem(onboardingCompletionStorageKey, "true");

    renderHarness({
      currentLiveServiceId: "service-1",
      screens: [makeScreen()],
      isLive: true,
      hasHydratedState: true
    });

    expect(screen.getByTestId("visible")).toHaveTextContent("false");
    expect(window.localStorage.getItem(onboardingCompletionStorageKey)).toBe("true");
  });

  test("shows the checklist again after reload when the completed flow is no longer satisfied", () => {
    window.localStorage.setItem(onboardingCompletionStorageKey, "true");

    renderHarness({
      hasHydratedState: true
    });

    expect(screen.getByTestId("visible")).toHaveTextContent("true");
    expect(window.localStorage.getItem(onboardingCompletionStorageKey)).toBe("false");
  });
});
