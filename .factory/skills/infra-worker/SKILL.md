---
name: infra-worker
description: Sets up foundational infrastructure, core systems, and platform architecture for the Worship Presenter project.
---

# Infrastructure Worker

NOTE: Startup and cleanup are handled by `worker-base`. This skill defines the WORK PROCEDURE.

## When to Use This Skill

Use for features that establish project infrastructure and core platform systems:
- Monorepo scaffold and build tooling
- Plugin system core (registry, lifecycle, context API)
- Database setup (schema, migrations, Drizzle ORM)
- WebSocket sync engine
- Theme system core
- Control panel shell/layout (SvelteKit scaffold)
- Display view shell (HTML/CSS/JS scaffold)

These features create the foundation that all other features build upon.

## Work Procedure

### 1. Understand the Feature

Read the feature description, preconditions, expectedBehavior, and verificationSteps from features.json carefully. Check `.factory/library/` for relevant architectural decisions and patterns. Check `.factory/research/` when the feature changes architecture, tooling, or technology usage in a way that could benefit from existing research context (especially `bun-hono-drizzle-research.md` and `svelte5-patterns-research.md`).

### 2. Plan the Implementation

Before writing any code, plan what files need to be created/modified. For infrastructure features, pay special attention to:
- Package boundaries (which package does this code belong in?)
- Export surfaces (what does this package export for other packages to consume?)
- Type definitions (shared types go in `packages/core/`)
- Configuration files (tsconfig, package.json, etc.)

### 3. Choose the Right Validation Strategy

For executable infrastructure changes that introduce or alter meaningful runtime behavior, write failing tests BEFORE implementation:
- Use `bun test` for all backend/core packages
- Use `vitest` for SvelteKit control panel components
- Test the public API surface of the module
- Cover expected behaviors from the feature spec
- Run tests to confirm they fail: `bun test <path>`

For docs-only, configuration-only, or warning-cleanup features with no meaningful new executable surface, skip forced TDD and instead define the smallest honest verification plan up front (for example existing characterization coverage, command validation, full validators, and cross-checking the real repo state). Record that choice explicitly in the handoff.

### 4. Implement

Build the feature to make tests pass, or complete the planned docs/config change without inventing fake tests:
- Follow patterns from `.factory/research/` docs
- Use `workspace:*` for cross-package dependencies
- Keep packages focused — don't put server code in core, UI code in server, etc.
- For SvelteKit: use Svelte 5 runes ($state, $derived, $effect), NOT Svelte 4 patterns
- For Hono: use route grouping for module boundaries
- For Drizzle: schema in packages/db or packages/server, migrations via drizzle-kit
- For WebSocket: use Hono's upgradeWebSocket helper with Bun's native pub/sub

### 5. Verify

Run the full verification suite:
1. `bun test` — all tests pass
2. `bun run typecheck` (if configured) — no type errors
3. `bun run lint` (if configured) — no lint errors
4. Manual verification: start the server (`bun run dev`) and verify the feature works as expected
5. Check that the feature integrates correctly with existing code

### 6. Update Shared Knowledge

If you discover important patterns, gotchas, or architectural decisions:
- Update `.factory/library/architecture.md` with decisions made
- Update `.factory/library/environment.md` with any env setup notes

## Example Handoff

```json
{
  "salientSummary": "Scaffolded Bun monorepo with 6 packages (core, server, control-panel, display, plugins/custom-slides, plugins/songs). Set up workspace references, shared tsconfig, and verified cross-package imports work. All packages build and bun test runs clean.",
  "whatWasImplemented": "Bun workspace monorepo with packages/core (plugin types, theme types, shared interfaces), packages/server (Hono app skeleton with health endpoint), packages/control-panel (SvelteKit scaffold with adapter-static), packages/display (static HTML shell), and plugin package stubs. Root package.json with workspace config, shared tsconfig.base.json, and dev scripts.",
  "whatWasLeftUndone": "",
  "verification": {
    "commandsRun": [
      { "command": "bun install", "exitCode": 0, "observation": "All workspace dependencies resolved, no errors" },
      { "command": "bun test", "exitCode": 0, "observation": "4 tests passed across core and server packages" },
      { "command": "bun run --filter @worship-presenter/server dev", "exitCode": 0, "observation": "Hono server started on port 4100, health endpoint returns 200" }
    ],
    "interactiveChecks": [
      { "action": "curl http://localhost:4100/health", "observed": "Returns {\"ok\":true} with 200 status" },
      { "action": "Verified cross-package import: server imports Plugin type from core", "observed": "TypeScript resolves correctly, no errors" }
    ]
  },
  "tests": {
    "added": [
      { "file": "packages/core/src/__tests__/plugin-types.test.ts", "cases": [
        { "name": "Plugin interface has required fields", "verifies": "Type contract for plugins" },
        { "name": "PluginContext provides registerSlideType", "verifies": "Context API shape" }
      ]},
      { "file": "packages/server/src/__tests__/health.test.ts", "cases": [
        { "name": "GET /health returns 200", "verifies": "Server starts and responds" },
        { "name": "GET /health returns ok:true", "verifies": "Health check response shape" }
      ]}
    ]
  },
  "discoveredIssues": []
}
```

## When to Return to Orchestrator

- A package dependency cycle is detected that requires architectural restructuring
- Build tooling (Bun, SvelteKit) has breaking bugs that block the feature
- The feature requires changes to an already-completed feature's public API
- Database migration conflicts with existing schema
