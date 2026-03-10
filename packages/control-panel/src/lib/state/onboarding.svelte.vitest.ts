import { describe, expect, test, vi } from "vitest";
import { createOnboardingState } from "./onboarding.svelte";
import type { ScreenSummary, ServiceSummary } from "$lib/types";
import { flushSync } from "svelte";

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

const createDefaultOptions = () => {
  let currentService: ServiceSummary | null = null;
  let screens: ScreenSummary[] = [];
  let isLive = false;

  return {
    refs: { get currentService() { return currentService; }, set currentService(v) { currentService = v; }, get screens() { return screens; }, set screens(v) { screens = v; }, get isLive() { return isLive; }, set isLive(v) { isLive = v; } },
    options: {
      getCurrentService: () => currentService,
      getScreens: () => screens,
      getIsLive: () => isLive,
      onCreateService: vi.fn().mockResolvedValue(null),
      onGoLive: vi.fn()
    }
  };
};

describe("createOnboardingState", () => {
  test("is visible when no service, no screens, and not live", () => {
    const { options } = createDefaultOptions();
    const state = createOnboardingState(options);

    expect(state.visible).toBe(true);
    expect(state.dismissed).toBe(false);
  });

  test("has three steps in correct order", () => {
    const { options } = createDefaultOptions();
    const state = createOnboardingState(options);

    expect(state.steps).toHaveLength(3);
    expect(state.steps[0]?.id).toBe("create-service");
    expect(state.steps[1]?.id).toBe("connect-display");
    expect(state.steps[2]?.id).toBe("go-live");
  });

  test("all steps start as not completed in fresh state", () => {
    const { options } = createDefaultOptions();
    const state = createOnboardingState(options);

    expect(state.steps[0]?.completed).toBe(false);
    expect(state.steps[1]?.completed).toBe(false);
    expect(state.steps[2]?.completed).toBe(false);
  });

  test("go-live step is disabled when no service or no screens", () => {
    const { options } = createDefaultOptions();
    const state = createOnboardingState(options);

    expect(state.steps[2]?.disabled).toBe(true);
  });

  test("create-service step is never disabled", () => {
    const { options } = createDefaultOptions();
    const state = createOnboardingState(options);

    expect(state.steps[0]?.disabled).toBe(false);
  });

  test("connect-display step is never disabled", () => {
    const { options } = createDefaultOptions();
    const state = createOnboardingState(options);

    expect(state.steps[1]?.disabled).toBe(false);
  });

  test("dismiss hides the checklist", () => {
    const { options } = createDefaultOptions();
    const state = createOnboardingState(options);

    expect(state.visible).toBe(true);

    flushSync(() => {
      state.dismiss();
    });

    expect(state.dismissed).toBe(true);
    expect(state.visible).toBe(false);
  });

  test("create-service step label and description are set", () => {
    const { options } = createDefaultOptions();
    const state = createOnboardingState(options);

    expect(state.steps[0]?.label).toBe("Create a Service");
    expect(state.steps[0]?.description).toContain("service");
  });

  test("connect-display step label and description are set", () => {
    const { options } = createDefaultOptions();
    const state = createOnboardingState(options);

    expect(state.steps[1]?.label).toBe("Connect a Display");
    expect(state.steps[1]?.description).toContain("display");
  });

  test("go-live step label and description are set", () => {
    const { options } = createDefaultOptions();
    const state = createOnboardingState(options);

    expect(state.steps[2]?.label).toBe("Go Live");
    expect(state.steps[2]?.description).toContain("display");
  });
});
