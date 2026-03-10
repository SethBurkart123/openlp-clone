---
name: refactor-worker
description: Performs behavior-preserving refactors and decomposition work on the Worship Presenter control panel.
---

# Refactor Worker

NOTE: Startup and cleanup are handled by `worker-base`. This skill defines the WORK PROCEDURE.

## When to Use This Skill

Use for behavior-preserving refactors where the primary goal is to improve structure without changing user-visible behavior:
- Breaking apart large Svelte components into smaller components
- Extracting Svelte 5 rune state modules (`.svelte.ts`)
- Moving inline types and utilities into dedicated modules
- Reorganizing component directories and import boundaries
- Adding characterization tests around existing behavior before moving code

## Work Procedure

### 1. Lock Down Existing Behavior First

Read the feature description and the assertion IDs in `fulfills`. Before moving code, identify the existing tests that cover the touched behavior and run them as a baseline. If coverage is thin, add characterization tests first and confirm they fail when behavior is intentionally broken.

### 2. Map the Extraction Boundary

Write down exactly what is moving and what is staying:
- state variables / derived values / effects
- pure helper functions
- inline types/interfaces
- UI sections and callbacks

Do not start moving multiple unrelated domains at once unless the feature explicitly requires it.

### 3. Add or Expand Characterization Tests Before Refactor

For the touched area, add tests that lock in current behavior before implementation changes:
- component interaction tests with `vitest` + `@testing-library/svelte`
- state-module tests for extracted `.svelte.ts` files
- parser / utility tests for edge cases and malformed payloads

Run the new tests first and confirm they pass against the old behavior before continuing.

### 4. Refactor in Small, Reversible Slices

Perform the refactor in this order when applicable:
1. extract types/constants
2. extract pure utilities
3. extract state modules
4. move presentational components
5. shrink the page shell to orchestration only

After each slice, run the most relevant tests before continuing. Do not stack many unverified moves together.

### 5. Preserve Contracts Exactly

Keep these contracts stable unless the feature explicitly changes them:
- relative `/api/*` and `/ws` usage in control-panel code
- Svelte 5 patterns only (`$state`, `$derived`, `$effect`, `$props`)
- existing callback prop interfaces used by extracted components
- current service, theme, screen, and live-engine semantics

If you discover the refactor requires a behavior change to complete safely, stop and return to orchestrator.

### 6. Verify User-Visible Behavior End-to-End

After tests pass, manually verify the touched flows in the browser. For control-panel refactors, always include:
- page loads and WebSocket connects
- touched panels still render and respond
- edited modals/dialogs open and close correctly
- no layout breakage at normal desktop width

If the feature affects live/display state, also verify the display flow or explain exactly what blocked verification.

### 7. Run Full Validators Before Handoff

Before ending the session run:
1. targeted `vitest` files for the changed area
2. full control-panel tests
3. root test command if feature risk is moderate/high
4. root typecheck/lint commands from `.factory/services.yaml`

No handoff is complete with failing tests or unresolved regressions.

## Example Handoff

```json
{
  "salientSummary": "Extracted websocket and service orchestration out of the monolithic control-panel page into Svelte 5 rune modules, reduced +page.svelte to layout wiring, and kept existing WebSocket/service flows green. Added characterization tests for the new modules and manually verified the control panel still connected and updated live preview correctly.",
  "whatWasImplemented": "Created `websocket.svelte.ts` and `service.svelte.ts` under `$lib/state`, moved connection lifecycle, reconnect logic, service loading, add/remove/reorder, and save/load flows into those modules, updated the page shell to import the modules, and preserved the existing callback props expected by ServiceBuilder, PreviewPane, and TopNav. Added state-module vitest files covering reconnect behavior, service creation, snapshot rollback, and save/load parsing.",
  "whatWasLeftUndone": "Did not extract theme and screen state because they were intentionally left for the next feature to avoid combining unrelated domains in one session.",
  "verification": {
    "commandsRun": [
      {
        "command": "bun run --filter @worship-presenter/control-panel test -- src/test/page-shell.vitest.ts",
        "exitCode": 0,
        "observation": "Page-shell integration tests passed after the extraction."
      },
      {
        "command": "bun run --filter @worship-presenter/control-panel test",
        "exitCode": 0,
        "observation": "All control-panel vitest suites passed."
      },
      {
        "command": "bun run typecheck",
        "exitCode": 0,
        "observation": "Workspace typecheck passed with no new source errors."
      }
    ],
    "interactiveChecks": [
      {
        "action": "Opened the control panel and waited for the websocket status pill to connect.",
        "observed": "TopNav changed from Connecting to Connected without a full page reload."
      },
      {
        "action": "Created a service, added a song, and selected it in the service builder.",
        "observed": "ServiceBuilder updated correctly and preview pane reflected the selected content."
      }
    ]
  },
  "tests": {
    "added": [
      {
        "file": "packages/control-panel/src/lib/state/websocket.svelte.vitest.ts",
        "cases": [
          {
            "name": "reconnects after socket close",
            "verifies": "VAL-DECOMP-004 websocket lifecycle"
          },
          {
            "name": "dispatches display connect messages to screen refresh callback",
            "verifies": "VAL-DECOMP-004 screen refresh on display events"
          }
        ]
      },
      {
        "file": "packages/control-panel/src/lib/state/service.svelte.vitest.ts",
        "cases": [
          {
            "name": "creates a service before adding first item",
            "verifies": "VAL-DECOMP-010 auto-create service"
          },
          {
            "name": "restores snapshot when remove fails",
            "verifies": "VAL-DECOMP-016 optimistic rollback"
          }
        ]
      }
    ]
  },
  "discoveredIssues": []
}
```

## When to Return to Orchestrator

- The next extraction slice requires changing public behavior or API contracts
- Circular dependencies appear that require a broader architectural decision
- Existing tests are insufficient to lock behavior and you cannot add safe characterization coverage
- The refactor exposes a pre-existing bug that blocks proving behavior preservation
