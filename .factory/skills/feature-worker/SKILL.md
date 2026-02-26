---
name: feature-worker
description: Implements end-to-end features (plugins, service management, live engine, display system) on top of the Worship Presenter platform.
---

# Feature Worker

NOTE: Startup and cleanup are handled by `worker-base`. This skill defines the WORK PROCEDURE.

## When to Use This Skill

Use for features that implement functionality on top of the existing platform:
- Plugin implementations (Custom Slides, Songs, Images, Media)
- Service management (CRUD, save/load, reorder)
- Live engine (go live, navigation, blank, preview)
- Display rendering and sync
- Theme management UI and integration
- Multi-screen display system
- Any feature that uses the plugin API, WebSocket engine, or database

## Work Procedure

### 1. Understand the Feature

Read the feature description, preconditions, expectedBehavior, and verificationSteps carefully. Check what validation contract assertions this feature `fulfills` — these define your acceptance criteria. Read `.factory/library/` for relevant patterns and `.factory/research/` for technology-specific guidance.

### 2. Verify Preconditions

Before starting, verify that preconditions are met:
- Required packages/modules exist and export what's needed
- Database tables exist (check schema files)
- API endpoints this feature depends on are working
- If preconditions aren't met, return to orchestrator.

### 3. Plan the Implementation

For features that span multiple layers (most do), plan changes across:
- **Backend** (packages/server): API routes, database queries, WebSocket handlers
- **Core** (packages/core): Shared types, interfaces, utilities
- **Control Panel** (packages/control-panel): SvelteKit pages/components
- **Display** (packages/display): Renderer updates
- **Plugin** (packages/plugins/*): Plugin-specific code

### 4. Write Tests First (TDD)

Write failing tests BEFORE implementation:
- **Backend tests** (`bun test`): API endpoints, database operations, WebSocket message handling
- **Frontend tests** (`vitest`): Component rendering, user interactions, state management
- Cover each expected behavior from the feature spec
- Cover edge cases mentioned in validation assertions
- Run tests to confirm they fail

### 5. Implement Backend First, Then Frontend

Build in this order to avoid blocked dependencies:
1. Database schema changes / migrations (if needed)
2. API endpoints and WebSocket handlers
3. Core types and shared utilities
4. Control panel UI components
5. Display view rendering updates
6. Plugin integration code

**SvelteKit patterns (Svelte 5 ONLY):**
- Use `$state()` for reactive state, `$derived()` for computed values
- Use `$effect()` ONLY for side effects (WebSocket, DOM, timers)
- Use `$props()` for component props, NOT `export let`
- Use `{@render children?.()}` for composition, NOT `<slot />`
- Use callback props for events, NOT `createEventDispatcher`

**Plugin patterns:**
- Plugins implement the Plugin interface from `@worship-presenter/core`
- Plugins register slide types, editors, and renderers via PluginContext
- Plugin renderers return HTML strings or DOM manipulation functions
- Keep plugin code self-contained within its package

### 6. Manual Verification

After tests pass, manually verify the feature works end-to-end:
1. Start the server: check `.factory/services.yaml` for the start command
2. Open the control panel in agent-browser or describe what you'd test
3. Verify each validation assertion this feature claims to fulfill
4. Check that existing features still work (quick smoke test)
5. For display features: verify WebSocket sync by checking server logs or API

Each manual check = one `interactiveChecks` entry with specific action and observed result.

### 7. Run Full Validators

Before completing:
1. `bun test` — all tests pass (not just new ones)
2. Type checking passes (if configured)
3. Lint passes (if configured)
4. No orphaned processes left running

## Example Handoff

```json
{
  "salientSummary": "Implemented Custom Slides plugin with full CRUD editor in control panel, slide renderer for display views, and service integration. Created 12 tests covering editor interactions, API endpoints, and display rendering. Manually verified: create slides -> add to service -> go live -> navigate -> see on display. All working.",
  "whatWasImplemented": "Custom Slides plugin package with: SQLite schema (custom_slide_sets, custom_slides tables), REST API (GET/POST/PUT/DELETE /api/plugins/custom-slides), editor Svelte component with multi-slide editing, display renderer that outputs themed HTML slides, and plugin registration via PluginContext.registerSlideType(). Control panel library tab shows custom slides with create/edit/delete. Slides integrate with service builder and live engine.",
  "whatWasLeftUndone": "",
  "verification": {
    "commandsRun": [
      { "command": "bun test", "exitCode": 0, "observation": "32 tests passed, 0 failed" },
      { "command": "bun run typecheck", "exitCode": 0, "observation": "No type errors" },
      { "command": "curl -X POST http://localhost:4100/api/plugins/custom-slides -d '{\"title\":\"Test\",\"slides\":[{\"text\":\"Hello\"}]}'", "exitCode": 0, "observation": "Returns 201 with created slide set including id" },
      { "command": "curl http://localhost:4100/api/plugins/custom-slides", "exitCode": 0, "observation": "Returns array with the created slide set" }
    ],
    "interactiveChecks": [
      { "action": "Opened control panel at localhost:4101, clicked Custom Slides tab in library", "observed": "Library panel shows Custom Slides section with 'New Slide Set' button" },
      { "action": "Created new slide set 'Welcome' with 3 slides, clicked Save", "observed": "Slide set appears in library list immediately without page refresh" },
      { "action": "Added 'Welcome' slide set to service, clicked Go Live on it", "observed": "First slide appears on display at localhost:4100/display with default theme" },
      { "action": "Pressed Next twice in live controls", "observed": "Display advanced through slides 2 and 3 correctly" },
      { "action": "Edited slide set while not live, changed text of slide 1", "observed": "Changes saved, reflected in library and when re-added to service" }
    ]
  },
  "tests": {
    "added": [
      { "file": "packages/plugins/custom-slides/src/__tests__/api.test.ts", "cases": [
        { "name": "POST creates slide set", "verifies": "VAL-CSLIDE-001 API layer" },
        { "name": "GET returns all slide sets", "verifies": "Library listing" },
        { "name": "PUT updates slide set", "verifies": "VAL-CSLIDE-002 API layer" },
        { "name": "DELETE removes slide set", "verifies": "VAL-CSLIDE-003 API layer" }
      ]},
      { "file": "packages/plugins/custom-slides/src/__tests__/renderer.test.ts", "cases": [
        { "name": "renders slide text with theme", "verifies": "VAL-CSLIDE-005 display rendering" },
        { "name": "renders multiple slides in sequence", "verifies": "VAL-CSLIDE-004 navigation" }
      ]}
    ]
  },
  "discoveredIssues": []
}
```

## When to Return to Orchestrator

- A required API endpoint or database table doesn't exist yet (precondition not met)
- The plugin API is missing a method needed for this feature
- WebSocket message types need to be added to the core protocol
- A bug in a dependency (core, server) blocks implementation
- Requirements are ambiguous about expected behavior in a specific scenario
- The feature scope is significantly larger than described
