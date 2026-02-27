# User Testing

Testing surface, tools, URLs, setup steps, isolation notes, and known quirks.

**What belongs here:** How to manually test the application, testing URLs, available tools, test accounts, known quirks.

---

## Testing Surface

### Control Panel (Operator UI)
- URL: http://localhost:4101
- Tool: agent-browser
- Framework: SvelteKit SPA
- Key areas: Library panel, service builder, preview pane, live controls, theme editor, screen management

### Display View (Output)
- URL: http://localhost:4100/display
- Tool: agent-browser (separate window/tab)
- Lightweight HTML page connected via WebSocket
- Key areas: Slide rendering, theme display, transitions, idle state

### API
- Base URL: http://localhost:4100/api
- Tool: curl
- Health check: GET /health

### WebSocket
- URL: ws://localhost:4100/ws
- Used by display views and control panel for real-time sync

## Setup Steps
1. Start server: see `.factory/services.yaml` (port 4100)
2. Start control panel: see `.factory/services.yaml` (port 4101)
3. Open control panel in browser
4. Open display view in separate browser window

## Known Quirks
- Port 4100 may already be occupied by a healthy server between worker sessions; if start fails with EADDRINUSE, run the server healthcheck first and reuse the running service when healthy.
- Browser WebSocket clients cannot set custom upgrade headers (for example, `x-client-id`), so reconnect identity must use query params, cookies, or an in-band first message protocol.
