# Environment

Environment variables, external dependencies, and setup notes.

**What belongs here:** Required env vars, external API keys/services, dependency quirks, platform-specific notes.
**What does NOT belong here:** Service ports/commands (use `.factory/services.yaml`).

---

## Runtime
- Bun 1.3.9 (macOS, 16 CPU cores, 128GB RAM)
- No Docker required
- SQLite database stored at `data/app.sqlite`

## Dependencies
- Hono: HTTP framework for Bun
- Drizzle ORM: Database ORM with SQLite driver (`bun:sqlite`)
- SvelteKit 2 with Svelte 5: Frontend framework in SPA mode
- No external services or API keys required

## Validation Workflow
- Root `bun test` runs `bun test ./tooling-config.test.ts && turbo run test`, so it includes the control-panel Vitest suite alongside backend/core/plugin tests.
- Use `bun run --filter @worship-presenter/control-panel test` when you need a narrower frontend-only test loop.

## Service Lifecycle Gotcha
- `bun run dev:server` ultimately spawns a `bun --hot src/index.ts` child. The manifest stop command (`lsof -ti :4100 | xargs kill`) can leave that child listening on port `4100`; if that happens, also kill the session-started server PID tree directly to complete cleanup before restarting.
