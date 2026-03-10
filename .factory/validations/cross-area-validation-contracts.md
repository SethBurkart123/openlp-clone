# Cross-Area Validation Contracts

Assertions that verify flows spanning multiple milestone areas:
- **M1**: DX Foundation (Turborepo, docs, scripts)
- **M2**: Control Panel Decomposition (breaking apart the 4682-line `+page.svelte` monolith)
- **M3**: Display Connection UX (QR codes, onboarding, friendly naming)

---

## Developer Journey × Full Stack (M1 + M2 + M3)

### VAL-CROSS-001: Clone-to-Running-App in Under 5 Minutes
A developer clones the repo, runs `bun install`, then starts both services (`bun run dev` for server on :4100 and the control panel on :4101). The control panel loads in the browser and the WebSocket status pill shows "Connected".

**Pass**: Control panel at `localhost:4101` renders the full layout (Library, Service, Preview, Screen Management, Live Controls), and the TopNav connection status transitions from "Connecting" to "Connected" within 5 seconds.
**Fail**: Any step errors out, the page white-screens, or WebSocket stays in "Connecting"/"Reconnecting" indefinitely.
**Evidence**: Run `bun install && PORT=4100 bun run --filter @worship-presenter/server dev` and `bun run --filter @worship-presenter/control-panel dev`. Observe browser at `localhost:4101`. Check that the Vite proxy config (`/api` → `:4100`, `/ws` → `ws://localhost:4100`) is correctly forwarding.

---

### VAL-CROSS-002: Dev Server Proxy Bridges Control Panel to Server APIs
The control panel SvelteKit dev server (port 4101) proxies `/api/*` and `/ws` to the Hono server (port 4100). After decomposition (M2), all extracted components must continue to use the same relative API paths (`/api/plugins`, `/api/services`, `/api/live`, `/api/themes`, `/api/screens`, `/api/view-templates`), and these paths must resolve through the Vite proxy.

**Pass**: Every API call in every extracted component uses a relative path starting with `/api/` (no hardcoded `localhost:4100`), and the Vite proxy forwards them successfully. The display page at `localhost:4100/display` loads and connects via `ws://localhost:4100/ws`.
**Fail**: Any extracted component hardcodes an absolute URL, or the proxy configuration is missing routes that new components need.
**Evidence**: Grep extracted component files for `localhost:4100` (should find zero matches). Verify `vite.config.ts` proxy entries. Test that `fetch("/api/plugins")` from a decomposed component returns 200.

---

### VAL-CROSS-003: `bun run dev` Starts Server and Developer Can Test Display Connection Locally
After running the documented dev commands, a developer can open `localhost:4100/display` in a second browser tab. The display page connects via WebSocket, and the Screen Management panel in the control panel shows a new screen entry with "online" status.

**Pass**: Opening `/display` triggers a `display:connect` WebSocket message. The control panel's `handleSocketMessage` handler calls `loadScreens()` on receiving this event, and the ScreenManagementPanel renders the new screen with `connectionStatus: "online"`.
**Fail**: The display page fails to load (server's `createDisplayRoutes` cannot find `display/public/index.html`), WebSocket connection fails, or the screen does not appear in the control panel.
**Evidence**: Open `localhost:4100/display`. In the control panel, check Screen Management section transitions from "No display screens yet" to showing a screen entry. Inspect WebSocket frames for `display:connect` message.

---

### VAL-CROSS-004: Developer Makes a Change to an Extracted Component and Sees Hot Reload
After decomposition (M2), a developer edits a newly extracted Svelte component (e.g., a child of what was formerly in `+page.svelte`). Vite HMR propagates the change to the browser without a full page reload, and the WebSocket connection to the server is not lost.

**Pass**: Edit a decomposed component's text or style. The browser reflects the change within 2 seconds. The TopNav connection status remains "Connected" throughout.
**Fail**: Full page reload occurs (losing WebSocket state), or HMR fails and requires manual refresh.
**Evidence**: Edit an extracted component while watching the browser. Verify the TopNav status pill never flashes "Connecting" or "Reconnecting".

---

### VAL-CROSS-005: `bun test` Runs All Unit Tests Across Packages Including Decomposed Components
After decomposition (M2) creates new component files with associated `.vitest.ts` test files, `bun test` at the root discovers and runs all tests, including the new ones.

**Pass**: `bun test` exits with code 0. All existing tests (e.g., `LibraryPanel.svelte.vitest.ts`, `ServiceBuilder.svelte.vitest.ts`, `LiveControls.svelte.vitest.ts`, etc.) pass. New test files for extracted components are discovered and pass.
**Fail**: Tests fail due to broken imports, missing props, or changed component interfaces. Test discovery misses new files.
**Evidence**: Run `bun test` at the repo root. Verify exit code and test count includes new component tests.

---

### VAL-CROSS-006: `bun run typecheck` Passes Across All Workspace Packages After Decomposition
After M2 decomposition, running `bun run typecheck` (which runs `--filter '*' typecheck`) validates that all inter-package type contracts are satisfied, including the `@worship-presenter/core` types used by both control panel components and server code.

**Pass**: `bun run typecheck` exits with code 0 across all packages: `core`, `server`, `control-panel`, `display`, and all plugins.
**Fail**: Type errors in decomposed components (e.g., missing prop types, broken imports from `$lib/types`), or cross-package type mismatches.
**Evidence**: Run `bun run typecheck`. Check that all `tsconfig.tsbuildinfo` files update cleanly.

---

## Full User Journey: Content Creation → Live Display (M2 + M3)

### VAL-CROSS-007: Create Song → Add to Service → Go Live → Display Renders It
A user creates a song via the Songs editor (in the decomposed LibraryPanel), adds it to the service (via ServiceBuilder), selects it and presses "Go Live" (via LiveControls), and the display page renders the song lyrics.

**Pass**: The full chain works: `POST /api/plugins/songs` → song appears in library → `POST /api/services/:id/items` → item appears in ServiceBuilder → `POST /api/live/go` → server resolves slides via `live-engine.ts` → WebSocket broadcasts `live:state` with slide data → display's `renderLiveSlide()` renders lyrics on `layer-a` or `layer-b` with theme CSS applied.
**Fail**: Any link in the chain breaks: song doesn't appear in library after creation, service item fails to add, go-live returns an error, WebSocket doesn't broadcast, or display doesn't render text.
**Evidence**: Create a song, add to service, go live. Check display page shows lyrics. Inspect the `slide:update`/`live:state` WebSocket message for correct `text`, `themeCss`, and `html` fields.

---

### VAL-CROSS-008: Service Item Theme Assignment Propagates to Display Rendering
A user assigns a theme to a service item in the decomposed ServiceBuilder component. When that item goes live, the display renders it with the correct theme (background color/gradient/image, font family, font size, font color, text alignment).

**Pass**: `PUT /api/services/:id/items/:itemId/theme` succeeds. When the item goes live, the `live:state` WebSocket payload includes `themeCss` with the correct CSS declarations matching the theme's `backgroundType`, `fontFamily`, `fontSize`, `fontColor`, and `textAlign`. The display's `resolveThemeCss()` applies these to the slide surface.
**Fail**: Theme is stored but not resolved during live engine slide preparation, or `themeCss` is missing/default when a custom theme was assigned.
**Evidence**: Assign a gradient theme to a song. Go live. Inspect the live state payload's `themeCss` field. Check the display's `.slide-surface` element for matching inline styles.

---

### VAL-CROSS-009: Screen-Specific Display Template Assignment Persists After Decomposition
After M2 decomposition of the ScreenManagementPanel and M3's display connection UX, a user can assign different view templates (Main Projector, Stage Monitor, Lyrics Only) to different connected displays. The assignments are tracked by `syncEngine.updateScreenTemplate()` and respected during live rendering.

**Pass**: Connect two display tabs. In the control panel's decomposed ScreenManagementPanel, assign "Stage Monitor" to one and "Main Projector" to the other. Both screens update their template. The server's `knownScreens` map reflects the assignments. Each display receives its template-appropriate content.
**Fail**: Template assignment API fails, screen records lose their template on reconnection, or decomposed ScreenManagementPanel doesn't call `onTemplateChange` correctly.
**Evidence**: Open two `/display` tabs. Use the control panel to assign templates. Check `GET /api/screens` returns correct `assignedTemplate` for each. Verify `display:connect` payloads include correct screen info.

---

### VAL-CROSS-010: Display Reconnection Preserves Screen Identity and Shows Current Live State
When a display client reconnects (e.g., browser refresh), its `clientId` from `localStorage` enables the server to recognize it as an existing screen. The sync engine sends the current `live:state` immediately on reconnection.

**Pass**: After display reconnects, `syncEngine.handleOpen()` detects `reconnected: true`, sends `display:connect` with existing screen metadata, then sends `live:state` with the current live slide. The display resumes showing the correct content without operator intervention.
**Fail**: Reconnection creates a duplicate screen entry, or the display shows "WORSHIP PRESENTER READY" (idle) when it should show the current live slide.
**Evidence**: Go live with content. Refresh the display tab. The display should render the live slide within 1 second. Check that the Screen Management panel doesn't show a duplicate.

---

## First Visit & Navigability (M2 + M3)

### VAL-CROSS-011: First-Time User Sees Functional UI Without Prior Configuration
A brand-new user opens the control panel for the first time. Without any prior setup, they see the complete layout: Library panel (with plugin tabs for Custom Slides, Songs, Images, Media), Service panel (with "Create Service" button), Preview pane, Screen Management (with "No display screens yet" empty state), and Live Controls.

**Pass**: The `$effect` on mount calls `loadPlugins()`, `loadThemes()`, `loadViewTemplates()`, `loadScreens()`. Plugins load (or fall back to hardcoded `fallbackPlugin` entries). The UI renders all 5 major panels. No errors in console. The user can immediately click "Create Service" and start adding content.
**Fail**: The UI shows blank panels, the plugin tabs don't appear, or the user must perform hidden configuration steps before the UI is functional.
**Evidence**: Clear browser storage. Open `localhost:4101`. Verify all panels render. Check console for errors. Click through plugin tabs (Custom Slides, Songs, Images, Media).

---

### VAL-CROSS-012: All Features Are Reachable From the Main UI Without Secret URLs
After decomposition (M2), every feature that existed in the monolith `+page.svelte` is reachable from the main `+page.svelte` route. No feature requires the user to know a URL path, query parameter, or hidden keyboard shortcut (except Ctrl+S for save, which is a standard convention).

**Pass**: From `localhost:4101`, the user can: (1) switch between plugin tabs, (2) create/edit/delete content for all 4 plugin types, (3) create/save/load services, (4) manage themes via Settings button, (5) go live / navigate slides / blank, (6) manage screens, (7) control media playback — all via visible UI controls.
**Fail**: Any feature requires navigating to a different route, or decomposition moves functionality to a sub-route that isn't linked from the main page.
**Evidence**: Audit all routes in `packages/control-panel/src/routes/`. Verify `+page.svelte` is the only page. Check that all dialog triggers (theme manager, editors, load dialog) have visible buttons.

---

### VAL-CROSS-013: Display Page Is Accessible From Control Panel Context
A user operating the control panel can discover how to open a display window. The Screen Management panel's empty state says "Open a display window to register a screen." After M3, this should be enhanced with a direct link or QR code to `http://<server>/display`.

**Pass (current)**: The empty state text exists. A user who knows to navigate to `:4100/display` sees the display. **Pass (post-M3)**: The Screen Management panel includes a clickable link or QR code that opens or shows the display URL.
**Fail**: There is no indication anywhere in the control panel UI about how to connect a display.
**Evidence**: Check the ScreenManagementPanel empty state text. Post-M3, verify a link/QR code element exists that resolves to `/display` on the server.

---

## Post-Decomposition + Display UX Integration (M2 + M3)

### VAL-CROSS-014: Display Friendly Naming Works With Decomposed Screen Management
After M3 adds friendly naming (the current `renameScreen` function) and M2 decomposes the ScreenManagementPanel, the rename flow still works end-to-end: user edits the name input → `commitRename()` fires → `PUT /api/screens/:id/name` → server updates `knownScreens` map → control panel refreshes.

**Pass**: Rename a screen in the decomposed component. `PUT /api/screens/:id/name` returns 200 with updated record. The name persists on the next `GET /api/screens` call. The display's status indicator updates if the server pushes screen info.
**Fail**: Decomposed component loses the `onRename` callback binding, or the parent page doesn't wire it to `renameScreen()`.
**Evidence**: Connect a display. Rename it in the ScreenManagementPanel. Verify via `GET /api/screens` that the name persists. Refresh the control panel and verify the name still shows.

---

### VAL-CROSS-015: Transition Type Selection Propagates From Decomposed LiveControls to Display
After M2 decomposes the LiveControls component, changing the transition type (Fade, Cut, Slide Left, Slide Right) must propagate from the decomposed component → parent page → `PUT /api/settings/transition` → live engine → WebSocket `live:state` → display applies `transition-{type}` CSS class.

**Pass**: Select "Slide Left" in the decomposed LiveControls. The `onTransitionChange` callback fires. The parent calls `handleTransitionChange()`. The server's `liveEngine.setTransition()` updates state. Next slide change broadcasts with `transitionType: "slide-left"`. The display's `setTransitionType()` applies `transition-slide-left` class and the visual transition works.
**Fail**: The callback chain breaks at any point (decomposed component → parent → API → sync engine → display).
**Evidence**: Change transition to "Slide Left". Go live and navigate slides. Observe the display transitions. Inspect the `live:state` WebSocket payload for `transitionType: "slide-left"`.

---

### VAL-CROSS-016: Service Preloading Works End-to-End With Decomposed Components
After M2 decomposition, when a user goes live, the display client preloads all slides in the current service via `GET /api/services/:id/preload`. The `slideCache` in the display is populated, enabling instant transitions for subsequent slides.

**Pass**: Go live with a multi-item service. The display fetches `/api/services/:id/preload` (triggered by `currentServiceId` in `live:state`). The `preloadService()` function caches slides via `cacheSlide()`. Navigating to the next slide renders instantly from cache.
**Fail**: The `currentServiceId` is not included in the live state payload after decomposition, or the preload endpoint is not called.
**Evidence**: Go live. Check the display's Network tab for a `/api/services/:id/preload` request. Navigate slides and verify no additional fetch per slide.

---

### VAL-CROSS-017: Media Playback Controls Span Decomposed UI → Server → Display
After M2 decomposes LiveControls (which contains media play/pause/stop buttons), the media control flow must work: decomposed LiveControls → parent handlers → `POST /api/live/media/{play|pause|stop}` → server broadcasts `live:media:{play|pause|stop}` → display's `applyMediaTransportCommand()` controls the `<video>` or `<audio>` element.

**Pass**: Go live with a media item. Press Play in decomposed LiveControls. The `onMediaPlay` callback fires → `handleMediaPlay()` → `callMediaPlaybackAction("play", mediaId)` → server returns 200 → sync engine broadcasts `live:media:play` → display calls `mediaElement.play()`.
**Fail**: Decomposed component doesn't pass media state correctly, or the `mediaIsLive` derived value breaks after decomposition.
**Evidence**: Add a media item to service, go live, press Play. Verify the display plays the media. Check WebSocket for `live:media:play` message.

---

### VAL-CROSS-018: WebSocket Connection State Is Correctly Shared Across Decomposed Components
After decomposition, the WebSocket connection status (connecting/connected/reconnecting/disconnected) must be correctly passed from the parent page to all decomposed components that depend on it: TopNav (shows status pill), LiveControls (disables buttons when disconnected), and any new M3 onboarding components.

**Pass**: Disconnect the server. TopNav shows "Reconnecting", LiveControls disables all buttons (`!isConnected` guards). Restart the server. All components reflect "Connected" state simultaneously.
**Fail**: One component shows "Connected" while another shows "Reconnecting", or LiveControls allows actions while disconnected.
**Evidence**: Stop the server process while the control panel is open. Verify all components show disconnected state. Restart and verify recovery.

---

### VAL-CROSS-019: Blank Toggle Works Across Decomposed LiveControls and Display
After M2 decomposes LiveControls and M3 adds display UX enhancements, the blank toggle must: update the `blanked` state in the live engine → broadcast via WebSocket → display applies `mode-blank` CSS class (hiding all slide layers and status indicator).

**Pass**: Go live with content. Press "Blank" in decomposed LiveControls. The button text changes to "Unblank" (via `isBlanked` prop). The display switches to `mode-blank` (black screen). Press "Unblank" — display resumes showing the slide.
**Fail**: Blank state doesn't propagate to display, or the decomposed component's `isBlanked` prop is not bound correctly.
**Evidence**: Go live, press Blank. Check display has `mode-blank` class on `#display-root`. Press Unblank, verify `mode-live` is restored and slide content reappears.

---

### VAL-CROSS-020: Save/Load Service Roundtrip Preserves Content Titles After Decomposition
After M2 decomposes the service toolbar and load dialog, saving and loading a service must preserve content titles in the `contentTitleById` state. The `registerPreviewTitles()` function must be called with the loaded preview, and the decomposed ServiceBuilder must receive correct `title` values for each item.

**Pass**: Create a service with a song ("Amazing Grace") and custom slides ("Welcome"). Save it. Create a new service. Load the saved service. The ServiceBuilder shows "Amazing Grace" and "Welcome" (not raw content IDs).
**Fail**: After loading, service items display content IDs instead of titles, because `registerPreviewTitles()` was not called or `contentTitleById` is not shared with the decomposed ServiceBuilder.
**Evidence**: Save a service with multiple items. Load it. Verify all items in the ServiceBuilder show human-readable titles.
