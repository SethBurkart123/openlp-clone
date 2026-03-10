# Contributing

Thanks for contributing to Worship Presenter.

This repository uses Bun workspaces, Turborepo, a Bun + Hono server, and a SvelteKit control panel. The quickest way to stay productive is to use the root scripts and keep changes inside the package that owns the behavior you are touching.

## Before You Start

1. Install [Bun](https://bun.sh/) and Git.
2. Clone the repository and install dependencies:

   ```bash
   bun install
   bun run setup
   ```

3. Start the full local environment:

   ```bash
   bun run dev
   ```

4. Open the app surfaces you need:
   - Control panel: `http://localhost:4101`
   - Display page: `http://localhost:4100/display`

`bun run setup` is idempotent, so rerun it whenever dependencies or database schema change.

## Branch Naming

Use short, descriptive branch names with a clear prefix. Examples:

- `feature/display-qr-sharing`
- `fix/live-engine-reconnect`
- `dx/readme-onboarding`
- `refactor/control-panel-library-state`

Prefer lowercase words separated by hyphens.

## Development Workflow

Use this loop for normal work:

1. Create a branch.
2. Run `bun install` if dependencies changed.
3. Run `bun run setup` if you need to refresh local data or migrations.
4. Run `bun run dev` for the full app, or `bun run dev:server` / `bun run dev:control-panel` when isolating one side.
5. Make your change in the package that owns the behavior.
6. Run the relevant validators before you push.

Recommended root-level checks:

```bash
bun run test
bun run typecheck
bun run lint
```

Notes:

- `bun run dev:control-panel` expects the server to already be running on port `4100` because Vite proxies `/api` and `/ws` there.
- `bun run build` currently matters most for the control-panel production output.
- Local runtime data lives in `data/`, which is intentionally gitignored.

## Repository Map

```text
packages/
├── control-panel/  operator UI (SvelteKit)
├── core/           shared contracts and types
├── display/        display runtime helpers and static assets
├── server/         Hono API, WebSocket sync, live engine, persistence
└── plugins/        plugin packages for content types
```

Dependency flow:

```text
packages/core
├── used by packages/server
├── used by packages/control-panel
├── used by packages/display
└── used by packages/plugins/*

packages/server
├── loads built-in plugins
├── serves /api, /ws, and /display
└── broadcasts live state to display clients
```

## Pull Request Expectations

Before opening a PR:

- keep the branch focused on one change set
- run the validators that cover your change, at minimum `bun run test`, `bun run typecheck`, and `bun run lint` unless the change is explicitly docs-only
- include a clear summary of what changed and why
- call out any follow-up work, tradeoffs, or known limitations
- include screenshots or short recordings for visible UI changes
- mention any manual verification steps reviewers should repeat

Good PR descriptions make it easy for a reviewer to answer:

1. What changed?
2. Why was it needed?
3. How was it verified?

## Extending the Control Panel

When adding UI behavior in `packages/control-panel`:

- use Svelte 5 patterns only
- keep API calls relative (`/api/*`) and WebSocket connections relative (`/ws`)
- prefer existing component and domain boundaries instead of adding more logic to route files
- add or update Vitest coverage when behavior changes

If you need to touch shared contracts, move those types into `packages/core` instead of redefining them in the UI.

## How to Add a Plugin

Plugins are supported by the architecture, but they are **not** fully auto-discovered yet. Adding a new plugin usually means updating the plugin package, the server, and the control panel together.

### 1. Create the plugin package

Add a new workspace package under `packages/plugins/<your-plugin>` with a `package.json` that depends on `@worship-presenter/core` via `workspace:*`.

### 2. Export a `Plugin`

In the plugin package, export a `Plugin` implementation from `src/index.ts`.

Inside `initialize(context)`, register the pieces your content type needs:

- `context.registerSlideType(...)`
- `context.registerSlideResolver(...)`
- `context.registerEditor(...)`
- optionally `context.registerViewTemplate(...)`

Use `context.getThemeEngine()` and `context.getDB()` only when the plugin truly needs them.

### 3. Load the plugin on the server

Built-in plugins are currently imported manually in `packages/server/src/app.ts` and loaded through the server's default plugin list. Add your plugin there and add the workspace dependency to `packages/server/package.json`.

### 4. Add server-side CRUD and persistence if needed

If your plugin manages stored content, wire its store and routes into `packages/server/src/plugins/` and `packages/server/src/plugins/routes.ts`.

### 5. Wire the control panel

If the new plugin needs authoring UI, connect it in `packages/control-panel`:

- fetch plugin metadata from `/api/plugins`
- add UI for the plugin's editor and list views
- point the UI at the plugin's `/api/plugins/<type>` routes
- update any fallback plugin metadata used by the control panel

### 6. Test the full path

At a minimum, add coverage where the change lives:

- plugin package tests for registration and rendering behavior
- server tests for API/storage/live resolution behavior
- control-panel tests if you add or change authoring UI

Then rerun the root validators.

## Submitting Your Change

When the branch is ready:

1. Rebase or merge the latest `main` as needed.
2. Rerun validators.
3. Push your branch.
4. Open a PR with a concise title and verification notes.

If your change affects local setup, root scripts, or package boundaries, update the relevant repository docs in the same PR.
