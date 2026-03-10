# Validation Contract — Display Connection UX

Area: Display Connection UX
Generated: 2026-03-10
Baseline: commit da7806a (main)

---

## Connection Discovery & Access

### VAL-DISPLAY-001: "Connect Display" button exists in control panel TopNav
The TopNav component must include a prominent "Connect Display" (or equivalent) button that allows users to initiate a display connection without memorizing a URL.
**Current state:** TopNav (`TopNav.svelte`) only has a brand name, connection status pill, and a "Settings" button. No display connection action exists.
**Pass criteria:** A clearly labeled button/action in the TopNav or main UI opens the display page URL or provides connection instructions.
**Evidence:** Inspect `packages/control-panel/src/lib/components/TopNav.svelte` for a button with display-connection intent. Verify it is rendered in the control panel shell.

### VAL-DISPLAY-002: "Connect Display" button opens the display URL in a new tab/window
Clicking the "Connect Display" button must open the display page (e.g., `http://<host>:4100/display`) in a new browser tab or window.
**Current state:** No such button exists. Users must manually type the URL.
**Pass criteria:** Button triggers `window.open()` or equivalent to `http://<host>:<port>/display`. The opened page loads successfully and connects via WebSocket.
**Evidence:** Click the button in the control panel; confirm a new tab opens with the display page content (black background, "WORSHIP PRESENTER READY" idle card).

### VAL-DISPLAY-003: Display URL is shown prominently in the control panel
The control panel must display the full display URL (e.g., `http://192.168.x.x:4100/display`) so users can share it with other devices on the LAN.
**Current state:** No display URL is rendered anywhere in the control panel UI.
**Pass criteria:** The display URL is visible in the screen management panel, a connection dialog, or the TopNav area. It should use the LAN IP (not `localhost`) when possible so other devices can reach it.
**Evidence:** Inspect rendered DOM for the display URL string. Verify it matches the actual server address.

### VAL-DISPLAY-004: Copy-to-clipboard button for the display URL
A "Copy" button adjacent to the display URL must copy the URL to the system clipboard.
**Current state:** No clipboard functionality exists in the control panel for any URL.
**Pass criteria:** Clicking the copy button invokes `navigator.clipboard.writeText()` (or equivalent) with the display URL. A visual confirmation (e.g., "Copied!" tooltip) appears briefly.
**Evidence:** Click the copy button; paste into a text editor and confirm the URL matches. Verify the confirmation feedback appears.

### VAL-DISPLAY-005: QR code encoding the display URL for LAN scanning
A QR code must be generated and displayed in the control panel that encodes the display URL, allowing phones/tablets to scan and connect.
**Current state:** No QR code generation exists anywhere in the codebase.
**Pass criteria:** A QR code image is rendered (via canvas, SVG, or img element) containing the display URL. Scanning it with a mobile device navigates to the display page, which loads and connects.
**Evidence:** Inspect the DOM for a QR code element. Scan with a phone camera/QR app and verify the decoded URL matches the display URL and loads successfully.

---

## Vite Dev Proxy

### VAL-DISPLAY-006: Vite dev proxy routes localhost:4101/display to the server display page
In development mode, navigating to `http://localhost:4101/display` must proxy through to the server's `/display` route (port 4100), so developers don't need to know about port 4100.
**Current state:** `vite.config.ts` only proxies `/api` and `/ws`. Navigating to `localhost:4101/display` would hit SvelteKit's router, likely returning a 404.
**Pass criteria:** `vite.config.ts` includes a proxy entry for `/display` targeting `http://localhost:4100`. Navigating to `http://localhost:4101/display` in a browser serves the display HTML page with the full rendering runtime.
**Evidence:** Check `packages/control-panel/vite.config.ts` for `/display` proxy config. Start both dev servers and navigate to `http://localhost:4101/display`; confirm it serves the display page (not a SvelteKit 404).

### VAL-DISPLAY-007: WebSocket connections from proxied display page work correctly
When the display page is loaded via the Vite proxy at port 4101, the WebSocket connection (`/ws`) must still connect successfully to the server.
**Current state:** `/ws` proxy exists, but the display page is not served through the proxy.
**Pass criteria:** Display page loaded at `localhost:4101/display` establishes a WebSocket connection through the existing `/ws` proxy. The status indicator changes from "CONNECTING…" to "CONNECTED".
**Evidence:** Open `localhost:4101/display` in dev mode; check browser DevTools Network tab for a successful WebSocket upgrade on `/ws`.

---

## Friendly Screen Naming

### VAL-DISPLAY-008: Display screens receive friendly auto-names like "Display 1" instead of UUIDs
When a display client connects, the server must assign a human-friendly name like "Display 1", "Display 2", etc., rather than using the raw client ID (which is a UUID like `display-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`).
**Current state:** `defaultScreenName` in `sync-engine.ts` (line 69) is `` `Screen ${screenId}` `` where `screenId` is the full client ID string (e.g., `Screen display-a1b2c3d4-...`). This produces names like "Screen display-a1b2c3d4-e5f6-7890-abcd-ef1234567890".
**Pass criteria:** New display connections receive sequential, friendly names like "Display 1", "Display 2". The naming function should track connected display count and assign the next available number.
**Evidence:** Connect two display clients; verify via `GET /api/screens` that `screenName` values are "Display 1" and "Display 2" (or similar friendly format), not UUID-based strings.

### VAL-DISPLAY-009: Friendly names persist across reconnections
If a display disconnects and reconnects (same client ID from localStorage), it should retain its previously assigned friendly name.
**Current state:** `syncScreenOnConnect` preserves `existing?.screenName` if the screen was previously known. This logic is correct but the initial name is unfriendly.
**Pass criteria:** After initial friendly name assignment, a reconnecting display (same `clientId`) retains its name. Verify by disconnecting and reconnecting a display.
**Evidence:** Connect a display (gets "Display 1"), close the tab, reopen it. `GET /api/screens` still shows "Display 1" for that screen.

### VAL-DISPLAY-010: Friendly names shown in control panel Screen Management panel
The Screen Management panel must display friendly names (not UUIDs) for each connected display.
**Current state:** `ScreenManagementPanel.svelte` renders `screen.screenName` in an editable input. The name is whatever the server provides, which currently includes the UUID.
**Pass criteria:** Each screen row in the panel shows a clean, human-friendly name. The UUID is only shown as secondary metadata (the `screen.screenId` in the status block).
**Evidence:** Open the control panel with a connected display; verify the name input shows "Display 1" (or similar), not a UUID string.

---

## Display Page Connection Overlay

### VAL-DISPLAY-011: Connection overlay shows helpful status when server is unreachable
When the display page cannot reach the server (WebSocket fails to connect), a prominent overlay must appear with reconnection information rather than just a tiny status indicator.
**Current state:** The display page has only a small `status-indicator` div (bottom-left, 0.75rem font) that shows "CONNECTING…" or "RECONNECTING…". There is no full-screen overlay explaining the situation or guiding the user.
**Pass criteria:** A visible overlay (modal-style or full-screen backdrop) appears when the connection status is "connecting" or "reconnecting", showing: (a) the current status, (b) that the system is attempting to reconnect, and (c) troubleshooting hints (e.g., "Ensure the Worship Presenter server is running").
**Evidence:** Start the display page with the server stopped. Verify a prominent overlay appears (not just tiny bottom-left text). Verify the overlay disappears once the server starts and the connection succeeds.

### VAL-DISPLAY-012: Connection overlay disappears on successful connection
When the WebSocket connection is established, the connection overlay must hide immediately.
**Current state:** The status indicator text changes to "CONNECTED" but there is no overlay to dismiss.
**Pass criteria:** The overlay fades or hides within 300ms of the WebSocket `open` event. The display returns to its normal idle or live rendering state.
**Evidence:** Start the display page with the server stopped (overlay visible), then start the server. Verify the overlay disappears and the display shows "WORSHIP PRESENTER READY" or the current live content.

### VAL-DISPLAY-013: Connection overlay shows during reconnection attempts with attempt count or backoff info
During reconnection cycles (server temporarily down), the overlay should indicate that reconnection is in progress and optionally show the attempt number or next retry time.
**Current state:** Only the tiny status indicator shows "RECONNECTING…". The exponential backoff delay ranges from 2s to 12s, but this is not communicated to the user.
**Pass criteria:** The overlay is visible during reconnection with text like "Reconnecting… (attempt 3)" or "Retrying in 4s". The user understands the system is actively trying to recover.
**Evidence:** Connect a display, stop the server, wait through multiple reconnect cycles. Verify the overlay updates on each attempt.

---

## First-Run Onboarding Checklist

### VAL-DISPLAY-014: Onboarding checklist appears when nothing is set up
When a user opens the control panel for the first time with no services, no connected displays, and no content, an onboarding checklist should guide them through initial setup.
**Current state:** No onboarding checklist exists. The user sees empty states in each panel independently (ServiceBuilder: "Your service is empty", ScreenManagementPanel: "No display screens yet", etc.) with no coordinated guidance.
**Pass criteria:** A dedicated onboarding component or section is visible when: (a) no service exists, (b) no screens are connected, and (c) no content is loaded. It presents steps like: "1. Create a service → 2. Connect a display → 3. Go live".
**Evidence:** Open the control panel with a fresh server (no data). Verify the onboarding checklist is visible. Verify it lists actionable steps.

### VAL-DISPLAY-015: Onboarding checklist step "Create service" is actionable
The "Create a service" step in the onboarding checklist must either directly trigger service creation or scroll/highlight the service creation button.
**Current state:** The "Create Service" button exists in the service toolbar section but there is no onboarding link to it.
**Pass criteria:** Clicking the "Create service" step in the onboarding either creates a service directly, or navigates/scrolls to the Create Service button with visual emphasis. After service creation, the step is marked complete.
**Evidence:** Click the "Create service" onboarding step. Verify it triggers or guides service creation. Verify the step shows a completion checkmark afterward.

### VAL-DISPLAY-016: Onboarding checklist step "Connect display" is actionable
The "Connect a display" step must provide the display URL, QR code, or open the display page — not just tell the user to connect.
**Current state:** No onboarding exists. The screen management empty state says "Open a display window to register a screen" with no URL or instructions.
**Pass criteria:** The onboarding step includes the display URL, a copy button, a QR code, or a "Connect Display" button. At minimum it provides the information needed to connect without prior knowledge.
**Evidence:** With no displays connected, verify the onboarding "Connect display" step renders connection information. Connect a display and verify the step is marked complete.

### VAL-DISPLAY-017: Onboarding checklist step "Go live" is actionable
The "Go live" step must guide the user to select a service item and go live, becoming available only after the prior steps are complete.
**Current state:** The "Go Live" button exists in LiveControls but there is no onboarding context.
**Pass criteria:** The onboarding step is disabled/greyed until a service exists and a display is connected. Once prerequisites are met, clicking it highlights or scrolls to the Go Live button in LiveControls.
**Evidence:** Complete steps 1 and 2, verify step 3 becomes active. Click it and verify it guides toward going live.

### VAL-DISPLAY-018: Onboarding checklist hides once all steps are completed
After all onboarding steps are done, the checklist should collapse or hide so it doesn't permanently occupy screen space.
**Current state:** No onboarding exists.
**Pass criteria:** Once all steps are marked complete (service created, display connected, gone live), the onboarding checklist auto-hides or collapses with an option to manually dismiss it.
**Evidence:** Complete all onboarding steps. Verify the checklist is no longer visible or is collapsed.

---

## Screen Management Empty State

### VAL-DISPLAY-019: Screen management empty state shows display URL and instructions
When no screens are connected, the empty state in the Screen Management panel must include the display URL and clear instructions for connecting a display.
**Current state:** The empty state shows: "No display screens yet." / "Open a display window to register a screen." — no URL, no instructions on where to navigate.
**Pass criteria:** The empty state includes: (a) the full display URL (e.g., `http://<host>:4100/display`), (b) brief instructions (e.g., "Open this URL on any device to connect a display"), and optionally (c) a copy button or QR code.
**Evidence:** Open the control panel with no displays connected. Inspect the `.empty-state` div in ScreenManagementPanel. Verify the display URL and instructions are present.

### VAL-DISPLAY-020: Screen management shows friendly names for connected displays
Connected displays in the screen list must show their friendly auto-assigned names.
**Current state:** Displays show `screen.screenName` which is currently `Screen display-<UUID>`.
**Pass criteria:** Connected displays show names like "Display 1", "Display 2" in the name input field. The UUID is relegated to the secondary `<small>` element in the status block.
**Evidence:** Connect two displays. Open Screen Management. Verify name inputs show "Display 1" and "Display 2" (not UUID-based strings).

### VAL-DISPLAY-021: Screen management allows renaming displays
Users must be able to rename displays from the Screen Management panel, overriding the auto-assigned name.
**Current state:** Renaming functionality exists via `onRename` prop and `PUT /api/screens/:id/name` endpoint. This should work correctly once friendly names are in place.
**Pass criteria:** Edit the name input, blur or press Enter, and verify the name persists. Verify via `GET /api/screens` that `screenName` is updated. Reconnecting the display retains the custom name.
**Evidence:** Rename "Display 1" to "Main Projector Screen". Refresh the page. Verify the name persists.

---

## End-to-End Flow Validation

### VAL-DISPLAY-022: Full first-run flow works end-to-end
A new user can complete the entire flow: open control panel → see onboarding → create service → add content → connect display → go live → see content on display.
**Current state:** The basic flow works (create service, add content, manually open display, go live) but requires prior knowledge of the display URL and has no guided experience.
**Pass criteria:** Starting from a clean state, a user following only on-screen prompts (no README or documentation) can successfully: create a service, add at least one content item, connect a display using information provided in the UI, and go live with content appearing on the display.
**Evidence:** Perform the full flow with a fresh server. Document each step and verify no external knowledge was required.

### VAL-DISPLAY-023: Multiple displays can connect simultaneously with distinct friendly names
Connecting multiple display clients results in each receiving a unique, sequential friendly name.
**Current state:** Each display gets a UUID-based name. The naming is unique but not friendly.
**Pass criteria:** Three display clients connecting receive "Display 1", "Display 2", "Display 3" respectively. All three appear in Screen Management with distinct names.
**Evidence:** Open three display tabs. Verify `GET /api/screens` returns three screens with sequential friendly names.

### VAL-DISPLAY-024: Display URL shown in control panel uses correct host for LAN access
The display URL must use the server's LAN IP address (not `localhost` or `127.0.0.1`) so that other devices on the same network can access it.
**Current state:** No display URL is shown. The server runs on port 4100 but the control panel has no awareness of the server's LAN address.
**Pass criteria:** The display URL shown in the UI uses a LAN-accessible address (e.g., `http://192.168.1.x:4100/display`). If LAN IP detection is not feasible, the URL should at least use `window.location.hostname` with the correct port.
**Evidence:** Open the control panel from a non-localhost address. Verify the displayed URL uses the same hostname, not `localhost`.

### VAL-DISPLAY-025: Screen management panel updates in real-time when displays connect/disconnect
When a display connects or disconnects, the Screen Management panel must update without requiring a page refresh.
**Current state:** The control panel calls `loadScreens()` on `display:connect` and `display:disconnect` WebSocket events (line 3888 of `+page.svelte`). This reactive refresh should work.
**Pass criteria:** Open the control panel. Connect a display in another tab. Verify the screen list updates within 2 seconds without page refresh. Close the display tab. Verify the screen status changes to "offline" automatically.
**Evidence:** Watch the Screen Management panel while connecting/disconnecting displays. Confirm real-time updates.

---

## Edge Cases & Resilience

### VAL-DISPLAY-026: Display page handles server not yet started gracefully
If the display page is opened before the server is running, it must show a clear connection overlay and automatically connect once the server starts.
**Current state:** The display page shows "CONNECTING…" in tiny text and retries with exponential backoff (2s to 12s). There is no helpful overlay.
**Pass criteria:** A prominent overlay explains the situation. Once the server starts, the display auto-connects within one retry cycle and the overlay disappears.
**Evidence:** Open the display page with no server running. Verify overlay appears. Start the server. Verify the display connects and shows "WORSHIP PRESENTER READY".

### VAL-DISPLAY-027: Display page reconnects after server restart
If the server restarts while a display is connected, the display must automatically reconnect and restore the live state.
**Current state:** WebSocket `close` event triggers `scheduleReconnect()` with exponential backoff. On reconnection, the server sends `display:connect` and `live:state` messages. This should work.
**Pass criteria:** Connect a display, go live with content. Restart the server. Verify the display reconnects and the content (or idle state) is restored automatically.
**Evidence:** Perform the restart scenario. Check that the display recovers to the correct state.

### VAL-DISPLAY-028: Copy-to-clipboard works in non-HTTPS contexts
Since development often runs over HTTP (not HTTPS), the clipboard API may be restricted. The copy button must handle this gracefully with a fallback.
**Current state:** No copy button exists yet.
**Pass criteria:** The copy button uses `navigator.clipboard.writeText()` with a try-catch. If it fails (non-secure context), a fallback is provided (e.g., selecting text for manual copy, or using `document.execCommand('copy')`). The user is never left with a silent failure.
**Evidence:** Test the copy button over HTTP (not HTTPS). Verify it either copies successfully or provides a clear fallback behavior.

### VAL-DISPLAY-029: QR code updates if the display URL changes (e.g., different network interface)
If the server address changes (e.g., laptop switches WiFi networks), the QR code and displayed URL should reflect the current address.
**Current state:** No QR code exists.
**Pass criteria:** The QR code and URL are computed from the current browser context (e.g., `window.location`) or server-reported address. They update if the page is reloaded on a new network. At minimum, refreshing the control panel regenerates the correct URL.
**Evidence:** Note the displayed URL, change networks, refresh the control panel. Verify the URL and QR code reflect the new address.

### VAL-DISPLAY-030: Display page works on mobile browsers (responsive layout)
Since users may scan a QR code with a phone/tablet, the display page must render correctly on mobile viewports.
**Current state:** The display page uses `<meta name="viewport" content="width=device-width, initial-scale=1.0">` and responsive CSS with `clamp()` values. It should work on mobile but is untested for the new overlay/connection features.
**Pass criteria:** The display page (including any new connection overlay) renders without horizontal scroll, text truncation, or layout breakage on a 375px-wide viewport (iPhone SE) and a 768px-wide viewport (iPad).
**Evidence:** Open the display page in Chrome DevTools responsive mode at 375px and 768px widths. Verify layout integrity for idle state, live content, and connection overlay.
