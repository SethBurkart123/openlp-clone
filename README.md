# Worship Presenter

Worship Presenter is a web-based church presentation platform (an OpenLP-style alternative) built for live services, multi-screen output, and plugin-driven content workflows.

## Features

- **Plugin-first content system** for songs, custom slides, images, and media
- **Live engine controls** for go-live, next/previous, and synchronized presentation state
- **Multi-screen management** with customizable view templates
- **Theme support** for consistent visual styling across outputs
- **Service management** for planning and running service items
- **WebSocket synchronization** between control panel and all display clients

## Tech Stack

- **Runtime & tooling:** Bun, TypeScript
- **Backend:** Hono, SQLite, Drizzle ORM
- **Frontend (control panel):** SvelteKit + Svelte 5 + Vite
- **Shared architecture:** Workspace packages for core contracts, display runtime, server, and plugins

## Quick Start

### Prerequisites

- [Bun](https://bun.sh/) installed

### Install dependencies

```bash
bun install
```

### Run in development

Start the server (port **4100**):

```bash
PORT=4100 bun run --filter @worship-presenter/server dev
```

Start the control panel (port **4101**) in a second terminal:

```bash
bun run --filter @worship-presenter/control-panel dev
```

## Architecture Overview

This repository is a monorepo organized by package responsibilities:

- `packages/core` — shared interfaces, contracts, and domain primitives
- `packages/server` — Hono API, WebSocket pub/sub, plugin loading, and live state orchestration
- `packages/control-panel` — SvelteKit operator UI for service planning and live control
- `packages/display` — display rendering runtime synced from server state
- `packages/plugins/*` — plugin implementations (`songs`, `custom-slides`, `images`, `media`)

## Development

Run all tests:

```bash
bun test
```

Run type checks across workspace packages:

```bash
bun run typecheck
```

## License

MIT
