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
- agent-browser may intermittently return transient automation errors (for example `os error 35`) or stale element references during fast UI updates; recovery is typically to wait briefly, take a fresh snapshot, and continue in the same session.
- Port 4100 may already be occupied by a healthy server between worker sessions; if start fails with EADDRINUSE, run the server healthcheck first and reuse the running service when healthy.
- Browser WebSocket clients cannot set custom upgrade headers (for example, `x-client-id`), so reconnect identity must use query params, cookies, or an in-band first message protocol.
- Media/Image upload flows may use dynamically created or hidden file inputs that are less stable for browser automation; if upload binding is flaky, verify resulting user-visible behavior in UI after a reliable upload path (for example, local API upload in the same environment).
- The Task-based `user-testing-flow-validator` launcher is currently misconfigured in this environment and can fail immediately with `Invalid model: custom:GPT-5.4`; when that happens, execute the equivalent flow coverage manually in the validator session and write the flow report yourself.

## Flow Validator Guidance: web-ui
- Always use a unique namespace prefix for test data (for example `utv-r2-a`, `utv-r2-b`) and only operate on items with your assigned prefix.
- Do not delete or edit content that does not use your namespace prefix.
- Run control panel and display checks in isolated browser sessions.
- If the flow needs seeded service/theme/content records, create only namespace-scoped fixtures.
- Capture evidence for each assertion: screenshots, relevant network observations, and browser console errors.

## Flow Validator Guidance: api
- Use unique namespace prefixes in payload titles/names (for example `utv-r2-api-*`).
- Never mutate or delete non-namespaced records.
- Prefer non-destructive checks first; only perform delete operations on records created in the same flow.
- Record request/response evidence for each assertion outcome.
- If API behavior contradicts UI behavior, record both and treat user-surface behavior as the source of truth for pass/fail decisions.

## Flow Validator Guidance: shell
- Use repo-root absolute paths in commands so parallel validators do not depend on shell state.
- Prefer read-only inspection commands first; if a command must mutate local runtime state, limit it to `data/`, `.factory/validation/`, or validator-owned log files.
- Reuse healthy shared dev services when present instead of starting duplicate listeners on ports `4100`/`4101`.
- If you need a background process, write logs to a unique validator-owned file and clean up only the PID you started.
- Record exact commands, exit codes, and the user-visible evidence they support for each assertion.
