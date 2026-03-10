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
- Use `bun run --filter @worship-presenter/control-panel test` when you need a narrower frontend-only test loop. The control-panel package now routes that script through `node ../../node_modules/vitest/vitest.mjs run --config ./vitest.config.ts` instead of the `vitest` bin shim because direct Bun-spawned uncached Vitest startups have intermittently hit an esbuild `write EPIPE` failure on current worker machines.
- Bare repo-root `bun test` now passes again after the misc-build-hygiene fixes: tsc-based package builds no longer emit test files into `dist/`, and the server migration path resolver works from either `src` or `dist` execution roots. Keep using the configured `bun run test` command for milestone validation, though, because it is still the only root command that also runs `tooling-config.test.ts` plus the Turbo workspace suites including the control-panel Vitest task.

## Service Lifecycle Gotcha
- `bun run dev:server` ultimately spawns a `bun --hot src/index.ts` child under the repo root/package-server working directories.
- Stop the local server with the manifest command (`python3 ./.factory/scripts/stop-dev-server.py 4100` via `.factory/services.yaml`), not a raw `lsof | kill` one-liner; the helper walks the repo-local Bun wrapper chain, sends `SIGTERM`, then falls back to `SIGKILL` so port `4100` is fully released before the next restart.
