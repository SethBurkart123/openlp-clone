# Worship Presenter

Worship Presenter is a web-based church presentation platform built for live services, multi-screen output, and plugin-driven content workflows.

## Prerequisites

Install these before you start:

- [Git](https://git-scm.com/)
- [Bun 1.3.9+](https://bun.sh/)
- Free local ports `4100` (server) and `4101` (control panel)

You do **not** need Docker, external services, or API keys for local development.

## Quick Start

From a fresh clone, this is the fastest supported path:

```bash
git clone <your-fork-or-repo-url>
cd openlp-clone
bun install
bun run setup
bun run dev
```

What those commands do:

- `bun install` installs workspace dependencies
- `bun run setup` is safe to rerun; it creates `data/` and runs database migrations
- `bun run dev` starts the server and control panel together in one terminal through Turborepo

When `bun run dev` is ready, open:

- Control panel: `http://localhost:4101`
- Display page: `http://localhost:4100/display`
- Server health check: `http://localhost:4100/health`

The unified dev command prints prefixed logs such as `@worship-presenter/server:dev` and `@worship-presenter/control-panel:dev`, so you can see which package produced each line.

## Root Commands

Use the root scripts unless you are debugging a single package.

| Command | What it does |
| --- | --- |
| `bun run setup` | Installs dependencies, ensures `data/` exists, and runs DB migrations. |
| `bun run dev` | Starts the server on `4100` and control panel on `4101` in one terminal. |
| `bun run dev:server` | Starts only the Hono server and display route on `4100`. |
| `bun run dev:control-panel` | Starts only the SvelteKit control panel on `4101` and expects the server to already be running on `4100`. |
| `bun run test` | Runs the root tooling checks and workspace test suites. |
| `bun run typecheck` | Runs workspace type checks. |
| `bun run lint` | Runs the current workspace lint step (currently typecheck-backed). |
| `bun run build` | Runs workspace builds; today this primarily emits the control-panel production build. |

## Architecture Overview

### Package map

```text
packages/
├── control-panel/         SvelteKit operator UI for planning services and controlling live output
├── core/                  Shared plugin contracts, slide/theme types, and view-template types
├── display/               Shared display runtime helpers and the static display app assets
├── server/                Hono API, WebSocket sync engine, live engine, screen management, and DB-backed routes
└── plugins/
    ├── custom-slides/     Custom slide set plugin
    ├── images/            Image and image-group plugin
    ├── media/             Video/audio plugin
    └── songs/             Song and section-based lyric plugin
```

### Data flow

1. The control panel calls relative `/api/*` endpoints for CRUD operations.
2. The control panel connects to `/ws` for live state and screen updates.
3. The server resolves service items through registered plugins.
4. The server broadcasts live state to connected display clients.
5. The display page renders the current slide with the resolved theme and view template.

### Plugin model

- Shared plugin contracts live in `packages/core`.
- Runtime plugin loading happens in `packages/server/src/app.ts` through the server's `PluginManager`.
- Current built-in plugins register slide types, slide resolvers, and editor metadata for `custom-slides`, `songs`, `images`, and `media`.
- The control panel reads plugin metadata from `/api/plugins`, but plugin CRUD endpoints and UI integration are still wired explicitly for each content type.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for:

- branch naming conventions
- local development and validation workflow
- pull request expectations
- plugin and UI extension guidance

## Tech Stack

- **Runtime & tooling:** Bun, Turborepo, TypeScript
- **Backend:** Hono, SQLite, Drizzle ORM
- **Frontend:** SvelteKit, Svelte 5, Vite
- **Testing:** Bun test, Vitest, svelte-check

## License

MIT
