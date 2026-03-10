# Control Panel Refactor

Refactor guidance for decomposing the control-panel monolith.

**What belongs here:** domain boundaries for extracted state/modules, page-shell responsibilities, known regression risks, and behavioral contracts that must stay stable during decomposition.

---

## Current Hotspots

- `packages/control-panel/src/routes/+page.svelte` is the main monolith and currently owns most orchestration
- Existing user-visible behavior is already covered by component tests plus `src/test/page-shell.vitest.ts`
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

## Page Shell Target

The final `+page.svelte` should be orchestration only:
- import domain modules
- wire callbacks into domain components
- render layout/overlays
- avoid inline types, parser helpers, or direct business logic

## Stability Rules

- Preserve relative `/api/*` and `/ws` fetch patterns from control-panel code
- Preserve current optimistic rollback behavior and error messaging
- Preserve keyboard shortcuts and modal overflow behavior
- Prefer characterization tests before moving behavior-heavy code
