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
3. Each plugin calls `ctx.registerEditor()` to register its editor component info
4. Control panel queries available plugins via REST API
5. Library panel renders tabs for each plugin
6. When content goes live, server sends slide data + renderer info to displays
7. Display uses the appropriate plugin renderer to render the slide
