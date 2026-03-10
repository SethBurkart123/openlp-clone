# Control Panel Refactor

Refactor guidance for decomposing the control-panel monolith.

**What belongs here:** domain boundaries for extracted state/modules, page-shell responsibilities, known regression risks, and behavioral contracts that must stay stable during decomposition.

---

## Current State (Post-Decomposition)

- `+page.svelte` is now 179 lines of pure layout orchestration — no state, no handlers, no effects
- All state is wired through `page-orchestrator.svelte.ts` which creates domain modules and cross-domain handlers
- Components live under `$lib/components/{domain}/` — editors, library, live, screens, service, shared, themes
- State modules live under `$lib/state/` — one per domain plus the page orchestrator
- 115 control-panel tests pass across 27 test files
- The highest-risk regressions are WebSocket lifecycle, service save/load, optimistic upload states, live controls, theme application, and screen-management updates

## Target Domain Boundaries

- `websocket` — connection lifecycle, reconnect, inbound message routing
- `service` — service CRUD, selection, save/load, add/remove/reorder
- `live-engine` — go live, navigation, blank, media transport, transition changes
- `library` — plugin tabs, library item loading, searches, optimistic upload state
- `themes` — theme list/detail load plus create/edit/delete
- `screens` — screen list, rename, template assignment, display discovery metadata
- `editors` — custom slides + songs modal state and save flows
- `confirmation` — in-app confirmation state and action dispatch

## Page Shell (Completed)

`+page.svelte` is now pure orchestration:
- Imports `createPageOrchestrator()` which wires all domain state modules
- Destructures state objects and handlers from the orchestrator
- Renders layout shell with domain components receiving state via props
- No `$state`, `$derived`, `$effect`, inline types, or function bodies
- Layout CSS (grid areas, breakpoints) stays in the page's `<style>` block

## Stability Rules

- Preserve relative `/api/*` and `/ws` fetch patterns from control-panel code
- Preserve current optimistic rollback behavior and error messaging
- Preserve keyboard shortcuts and modal overflow behavior
- Prefer characterization tests before moving behavior-heavy code
