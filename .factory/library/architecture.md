# Architecture

Architectural decisions, patterns, and conventions for Worship Presenter.

**What belongs here:** Design decisions, module boundaries, data flow patterns, plugin API surface, state management approach.

---

## Core Design Principles

1. **Plugin-first**: All content types are plugins. Core has zero knowledge of specific content types.
2. **WebSocket-synced**: All display views sync via WebSocket pub/sub. No polling.
3. **Separation of concerns**: packages/core defines interfaces, packages/server implements backend, packages/control-panel is the operator UI, packages/display is the output renderer.

## Data Flow

```
Control Panel (SvelteKit) 
  -> REST API (Hono) for CRUD operations
  -> WebSocket for live state changes (go live, next, prev, blank)
  -> Server broadcasts to all display clients via WebSocket pub/sub
  -> Display views render slides using plugin-provided renderers
```

## Plugin Registration Flow

1. Server loads plugins at startup
2. Each plugin calls `ctx.registerSlideType()` to register its content type + renderer
3. Each plugin calls `ctx.registerSlideResolver()` to register how service items resolve into live slides (used by `LiveEngine` for navigation/state)
4. Each plugin calls `ctx.registerEditor()` to register its editor component info
5. Control panel queries available plugins via REST API
6. Library panel renders tabs for each plugin
7. When content goes live, server resolves plugin content into concrete slide payloads, then sends current slide + preload data to displays
8. Display uses the slide payload and associated renderer/theme data to render output

## Media Transport Messaging Contract

- Live media transport state changes are currently delivered through `live:state` WebSocket messages (with updated `mediaPlaybackState` in the payload), not dedicated `live:media:*` event types.
- Display runtime transport behavior must therefore react to `live:state` payload changes for active media elements unless/ until a dedicated `live:media:*` publish path is implemented end-to-end.
