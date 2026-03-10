# Validation Contract — Control Panel Decomposition

> Generated from analysis of `packages/control-panel/src/routes/+page.svelte` (4,682 lines),
> 21 existing component files in `$lib/components/`, shared types in `$lib/types.ts`,
> 11 existing `*.vitest.ts` test files, and the page-level integration test suite at
> `src/test/page-shell.vitest.ts`.

---

## A. Structural / Architectural Assertions

### VAL-DECOMP-001: +page.svelte line count ≤ 400
After decomposition, `packages/control-panel/src/routes/+page.svelte` must contain **at most 400 lines** (including `<style>` block). It should consist exclusively of layout orchestration: imports, top-level grid/layout markup, and forwarding reactive state to child components.
Evidence: `wc -l packages/control-panel/src/routes/+page.svelte` ≤ 400.

### VAL-DECOMP-002: No inline type definitions remain in +page.svelte
All ~45 inline types currently declared inside the `<script>` block (e.g. `PendingConfirmationAction`, `EditableSongSection`, `ImageApiRecord`, `SongApiSection`, `SongApiSummary`, `SongApiRecord`, `MediaApiRecord`, `SongSectionType`, `ServiceItemsSnapshot`, `SavedServiceSummary`, `PersistedPreviewItem`, `PersistedServicePreview`, `PendingConfirmationCopy`, `LoadCustomSlidesLibraryOptions`, `LoadCustomSlidesLibraryResult`, `LoadSongsLibraryOptions`, `LoadSongsLibraryResult`, `LoadMediaLibraryOptions`, `LoadMediaLibraryResult`, `LoadImagesLibraryOptions`, `LoadImagesLibraryResult`, `ImageGroupApiRecord`, `ImageApiRecord`) must be extracted to `$lib/types/` module files.
Evidence: `grep -c 'type \|interface ' +page.svelte` returns 0 (excluding import statements).

### VAL-DECOMP-003: No inline utility functions remain in +page.svelte
Pure functions currently in the monolith (e.g. `generateUUID`, `normalizeMediaId`, `parseScreenSummary`, `parseViewTemplateOption`, `sortScreens`, `getOrCreateControlClientId`, `isObjectRecord`, `parseThemeSummary`, `parseThemeDetail`, `parseServiceSummary`, `parseServiceSummaryFromHeaders`, `parseSavedServiceSummary`, `parsePersistedPreviewItem`, `parsePersistedServicePreview`, `parseServiceItemRecord`, `parseErrorMessage`, `readJsonSafely`, `toDataUrl`, `formatSavedAt`, `formatSectionTypeLabel`, `createEditorSlide`, `toSongLibraryItem`, `toImageLibraryItem`, `toImageGroupLibraryItem`, `toImageGroupSummary`, `toMediaLibraryItem`, `mapCustomSlidesLibraryItems`, `isTempLibraryId`, `parseIncomingState`, `normalizeMediaId`, `defaultLabelForSongSection`, `buildLibraryItemsForPlugin`) must be extracted to `$lib/utils/` modules.
Evidence: `grep -cP '^\s+const \w+ = ' +page.svelte` shows only layout-level bindings, no function bodies.

### VAL-DECOMP-004: State is extracted into Svelte 5 rune modules (.svelte.ts)
All `$state`, `$derived`, and `$effect` declarations currently in the monolith must be moved to dedicated `.svelte.ts` modules organized by domain:
- `websocket.svelte.ts` — `connectionStatus`, `websocket`, `reconnectTimer`, `wsProtocol`, `wsUrl`, `isConnected`, `connectWebSocket`, `scheduleReconnect`, etc.
- `service.svelte.ts` — `currentService`, `serviceItems`, `selectedServiceItemId`, `isCreatingService`, `serviceSaving`, `serviceLoading`, `savedServices`, `loadDialogOpen`, `saveConfirmationMessage`, `loadConfirmationMessage`, `serviceMessage`, etc.
- `live-engine.svelte.ts` — `liveState`, `transitionUpdating`, `mediaPlaybackUpdating`, `callLiveAction`, `goLiveWithItem`, `handleGoLive`, `handlePrevious`, `handleNext`, `handleBlank`, `handleMediaPlay/Pause/Stop`, `handleTransitionChange`, `parseIncomingState`
- `library.svelte.ts` — `plugins`, `selectedPluginId`, `libraryItemsByPlugin`, `contentTitleById`, `addingContentId`, all `load*Library()` and `apply*LibraryItems()` functions
- `themes.svelte.ts` — `themes`, `themeManagerOpen`, `themeManagerLoading`, `themeManagerSaving`, `themeEditorOpen`, `editingTheme`, etc.
- `screens.svelte.ts` — `screens`, `viewTemplates`, `updatingScreenTemplateId`, `renamingScreenId`, `loadScreens`, `updateScreenTemplate`, `renameScreen`
- `editors.svelte.ts` — custom-slides editor state, songs editor state, all open/close/save editor functions
- `confirmation.svelte.ts` — `pendingConfirmationAction`, `pendingConfirmationCopy`, `confirmPendingAction`, `dismissPendingConfirmation`

Evidence: Each module file exists in `$lib/state/` (or equivalent), exports reactive state via functions or object, and `+page.svelte` imports from them rather than declaring state directly.

### VAL-DECOMP-005: Components organized by domain directory
Extracted components must be organized into domain directories under `$lib/components/`:
- `library/` — LibraryPanel and any sub-components
- `service/` — ServiceBuilder, service toolbar, load/save dialogs
- `live/` — LiveControls, PreviewPane
- `screens/` — ScreenManagementPanel
- `themes/` — ThemeManager, ThemeEditor, ThemeSelector
- `editors/` — CustomSlidesEditor, SongsEditor
- `shared/` — ConfirmationDialog, TopNav, common UI primitives

Evidence: `ls` of `$lib/components/` shows domain subdirectories; no flat component files remain (except possible `index.ts` barrel exports).

### VAL-DECOMP-006: No circular dependencies between state modules
State modules must have a clear dependency graph with no circular imports. WebSocket module may depend on live-engine for dispatching state updates, but live-engine must not import from websocket.
Evidence: A static import analysis (e.g. `madge --circular`) reports zero cycles.

---

## B. WebSocket / Real-time Communication Assertions

### VAL-DECOMP-007: WebSocket connection established on mount
On page mount, a WebSocket connection is opened to `ws[s]://{host}/ws?type=control&clientId={id}`. The `clientId` is persisted in `localStorage` under `worship-presenter.control-client-id`.
Evidence: Existing test "renders shell regions and establishes websocket connection" passes. `MockWebSocket.instances[0].url` contains `/ws`, `type=control`, and `clientId=`.

### VAL-DECOMP-008: WebSocket reconnection on close
When the WebSocket connection closes, a reconnection is scheduled after ~1,500ms. `connectionStatus` transitions through `connecting` → `connected` / `reconnecting` → `connected`.
Evidence: After `socket.close()`, a new `MockWebSocket` instance is created within ~2s. The UI shows "Reconnecting" then "Connected" states.

### VAL-DECOMP-009: live:state messages update preview pane
`live:state` WebSocket messages are parsed and applied to `liveState`, which drives the `PreviewPane` component.
Evidence: Existing test "applies websocket live state updates to preview pane" passes — text "WebSocket pushed slide" appears in DOM; blanked state shows "Output is currently blanked".

### VAL-DECOMP-010: display:connect / display:disconnect refresh screen list
WebSocket messages of type `display:connect` and `display:disconnect` trigger a call to `loadScreens()`.
Evidence: Existing test "screen list refreshes when display connect/disconnect websocket events arrive" passes — newly connected screens appear, disconnected screens show "offline".

### VAL-DECOMP-011: WebSocket cleanup on unmount
When the page component is destroyed, the WebSocket is closed, reconnect timer is cleared, and the global keydown listener is removed.
Evidence: After component unmount, `websocket.close()` was called, `reconnectTimer` is null, and no dangling `keydown` listener fires.

---

## C. Library Panel Assertions

### VAL-DECOMP-012: Plugin tabs render and selection works
Plugin tabs render for all registered plugins (custom-slides, songs, images, media, and any server-provided). Clicking a tab updates `selectedPluginId` and shows the corresponding library items.
Evidence: Existing `LibraryPanel.svelte.vitest.ts` tests pass. Tab aria-selected attributes toggle correctly.

### VAL-DECOMP-013: Custom Slides library loads from API
On mount, `GET /api/plugins/custom-slides` is called and library items are populated with correct `id`, `title`, `pluginType`, `slideCount`.
Evidence: Custom slides items appear in the library panel under the "Custom Slides" tab.

### VAL-DECOMP-014: Songs library loads and supports search
On mount, `GET /api/plugins/songs` is called. Typing in the search box triggers `GET /api/plugins/songs/search?q={query}`. Stale responses from earlier searches are ignored (sequence number check).
Evidence: Existing test "song search ignores stale responses from earlier requests" passes — only "New Song" appears, not "Old Song".

### VAL-DECOMP-015: Images library loads with groups
On mount, `GET /api/plugins/images` is called. Response includes both images and groups. Groups render as library items with image counts. Individual images render with thumbnails.
Evidence: Library shows group items (e.g., "Group 1 (3 images)") and individual image items.

### VAL-DECOMP-016: Media library loads with type labels and durations
On mount, `GET /api/plugins/media` is called. Media items render with "Video"/"Audio" labels and formatted durations.
Evidence: Existing test shows "Countdown.mp4", "Type: Video", "Duration: 1:35".

### VAL-DECOMP-017: Fallback plugins when server returns empty
If `GET /api/plugins` returns empty or fails, fallback plugins for custom-slides, songs, images, and media are injected.
Evidence: After a 500 response from `/api/plugins`, all four plugin tabs still appear.

---

## D. CRUD Operations Assertions

### VAL-DECOMP-018: Create custom slides via editor
Clicking "New" on custom-slides tab opens `CustomSlidesEditor` in create mode. Filling title + slides and clicking save sends `POST /api/plugins/custom-slides` and refreshes the library.
Evidence: After save, new item appears in library; editor closes; `serviceMessage` shows "Custom slide set created."

### VAL-DECOMP-019: Edit custom slides via editor
Clicking edit on an existing custom slide item sends `GET /api/plugins/custom-slides/{id}`, populates the editor, and save sends `PUT /api/plugins/custom-slides/{id}`.
Evidence: Editor opens with pre-filled data; after save, library refreshes; `serviceMessage` shows "Custom slide set updated."

### VAL-DECOMP-020: Delete custom slides with confirmation
Clicking delete shows a confirmation dialog. Confirming sends `DELETE /api/plugins/custom-slides/{id}`, refreshes library, and shows success message.
Evidence: Existing test "deletes a custom slide item through in-app confirmation" passes.

### VAL-DECOMP-021: Delete shows "still visible" when item persists after refresh
If the delete API succeeds but the refresh still returns the item, a specific "still visible" message is shown and the item is restored in the UI.
Evidence: Existing test "shows explicit message when deleted item still appears after refresh" passes.

### VAL-DECOMP-022: Delete shows refresh failure message
If the library refresh fails after a successful delete, a "library refresh failed" message is shown.
Evidence: Existing test "shows refresh failure message when library reload fails after delete" passes.

### VAL-DECOMP-023: Create song via editor
Clicking "New" on songs tab opens `SongsEditor` in create mode with fields for title, author, key, copyright, and sections. Saving sends `POST /api/plugins/songs`.
Evidence: Song appears in library after save; editor closes.

### VAL-DECOMP-024: Edit song via editor
Clicking edit on a song loads it via `GET /api/plugins/songs/{id}`, populates editor with sections sorted by order, and save sends `PUT /api/plugins/songs/{id}`.
Evidence: Editor opens with pre-filled sections; save updates the library.

### VAL-DECOMP-025: Delete song with confirmation
Deleting a song shows confirmation, sends `DELETE /api/plugins/songs/{id}`, refreshes library, handles "still visible" and refresh failure edge cases identically to custom slides.
Evidence: Song disappears from library after confirm; service message shows success.

### VAL-DECOMP-026: Upload image with optimistic UI
Clicking "Upload" on images tab opens a file picker. After selection, an optimistic placeholder item appears immediately. After the upload completes (`POST /api/plugins/images/upload`), the library refreshes. On success, the placeholder is reconciled with the real item.
Evidence: During upload, a temporary item is visible; after completion, the real item replaces it.

### VAL-DECOMP-027: Image upload retry and rollback on persistent refresh failure
If the image library refresh fails after upload, a retry is attempted. If both fail, the temporary entry is removed and a descriptive error message is shown.
Evidence: Existing test "image upload retries library refresh and removes temporary state when refresh still fails" passes.

### VAL-DECOMP-028: Temporary image IDs blocked from add-to-service
Items with `temp-image:*` or `temp-media:*` IDs cannot be added to the service. The add button is disabled and shows "Upload pending".
Evidence: Existing test "blocks add-to-service for temporary image entries" passes.

### VAL-DECOMP-029: Create image group
Clicking "New Group" prompts for a name, sends `POST /api/plugins/images/groups`, and refreshes the library.
Evidence: Existing test shows group creation flow.

### VAL-DECOMP-030: Assign image to group
Changing an image's group assignment sends `PUT /api/plugins/images/{id}/group` with optimistic UI update. On failure, the previous state is restored.
Evidence: Existing test "images library supports group creation, assignment, and deletion" passes.

### VAL-DECOMP-031: Delete image with confirmation
Deleting an image shows confirmation, sends `DELETE /api/plugins/images/{id}`, and handles refresh edge cases.
Evidence: Existing test confirms deletion flow.

### VAL-DECOMP-032: Upload media with optimistic UI
Clicking "Upload" on media tab opens a file picker for video/audio. Optimistic placeholder appears with correct mediaType label. After upload (`POST /api/plugins/media/upload`), library refreshes.
Evidence: Temporary "Video" or "Audio" item appears during upload; real item replaces it after success.

### VAL-DECOMP-033: Delete media with confirmation
Deleting media shows confirmation, sends `DELETE /api/plugins/media/{id}`, refreshes library, and shows success message.
Evidence: Existing test "media library supports upload, delete, and live playback controls" passes deletion flow.

---

## E. Service Builder Assertions

### VAL-DECOMP-034: Create service via toolbar
Clicking "Create Service" sends `POST /api/services` and then loads the new service via `GET /api/services/{id}`.
Evidence: Existing test "can create a service from the service toolbar" passes.

### VAL-DECOMP-035: Add item to service
Clicking "Add to service" on a library item calls `POST /api/services/{id}/items` with `pluginType` and `contentId`, then reloads the service.
Evidence: After add, item appears in ServiceBuilder; `serviceMessage` shows "Added {title} to service."

### VAL-DECOMP-036: Reorder service items
Moving a service item up/down sends `PUT /api/services/{id}/items/reorder` with the new `itemIds` array and reloads.
Evidence: After reorder, items appear in new order; on API failure, an error message is shown.

### VAL-DECOMP-037: Remove service item with confirmation
Removing an item shows confirmation, sends `DELETE /api/services/{id}/items/{itemId}`. On failure, the previous snapshot is restored via `applyServiceItemsSnapshot`.
Evidence: Item disappears after confirm; `serviceMessage` shows "Removed {title}."

### VAL-DECOMP-038: Per-item theme assignment
Changing a service item's theme sends `PUT /api/services/{id}/items/{itemId}/theme` and reloads.
Evidence: After change, `serviceMessage` shows "Updated theme assignment."

### VAL-DECOMP-039: Service item title resolution
Service item titles are resolved through `contentTitleById` lookup with plugin-specific key patterns (e.g., `custom-slides:{id}`, `songs:{id}`). Fallback chains check direct and prefixed keys.
Evidence: Service builder displays human-readable titles rather than raw content IDs.

### VAL-DECOMP-040: Auto-create service on first add
If no service exists when adding an item, `ensureService()` creates one first via `POST /api/services`, then adds the item.
Evidence: After adding to an empty state, both create and add-item API calls are made.

### VAL-DECOMP-041: Save current service
Clicking "Save" sends `POST /api/services/{id}/save` and shows confirmation with the file name. `Ctrl+S` / `Cmd+S` triggers the same action.
Evidence: Existing tests "saves current service and shows confirmation message" and "Ctrl+S triggers save shortcut" pass.

### VAL-DECOMP-042: Load saved service dialog
Clicking "Load" opens the load dialog, fetches `GET /api/services/saved`, allows selecting a file, previews via `POST /api/services/load` (dryRun), and loads via the same endpoint without dryRun.
Evidence: Existing test "opens load dialog, previews saved service, and loads it" passes.

### VAL-DECOMP-043: Service item selection syncs with live
Selecting a service item sets `selectedServiceItemId`. If the live engine is active (`liveState.state === "live"`), it also calls `POST /api/live/goto` to jump to that item.
Evidence: Clicking an item while live triggers a `/api/live/goto` call.

---

## F. Live Engine Assertions

### VAL-DECOMP-044: Go Live sends correct payload
Clicking "Go Live" sends `POST /api/live/go` with `serviceId` and `itemId`. If no items exist, an error message is shown instead.
Evidence: After clicking Go Live with items, `/api/live/go` is called with the selected or first item ID.

### VAL-DECOMP-045: Previous / Next navigation
Clicking Previous/Next sends `POST /api/live/prev` or `/api/live/next`. Both require live state to be active; otherwise, a guidance message is shown.
Evidence: Button clicks trigger correct API calls; error messages appear when not live.

### VAL-DECOMP-046: Blank toggle
Clicking Blank sends `POST /api/live/blank`. Requires live state to be active.
Evidence: Blank state toggles in the preview pane; API call is made.

### VAL-DECOMP-047: Media playback controls (play/pause/stop)
Play/Pause/Stop buttons send `POST /api/live/media/{action}` with normalized `mediaId`. Controls are only active when a media plugin item is live.
Evidence: Existing test "media library supports upload, delete, and live playback controls" passes play/pause/stop API calls.

### VAL-DECOMP-048: Transition type change
Changing transition type sends `PUT /api/settings/transition` and updates `liveState.transitionType` and `transitionDurationMs`.
Evidence: After change, `serviceMessage` shows "Transition set to {type}."

### VAL-DECOMP-049: Live state parsing validates all fields
`parseIncomingState` validates `state` (idle|live), `blanked` (boolean), normalizes `slide` object fields, parses `mediaPlaybackState`, and falls back gracefully for missing/malformed fields.
Evidence: Unit tests for `parseIncomingState` cover valid, partial, and invalid payloads.

---

## G. Theme Operations Assertions

### VAL-DECOMP-050: Open theme manager from settings
Clicking "Open settings" sets `themeManagerOpen = true` and triggers `loadThemes()` (GET /api/themes).
Evidence: Existing test "opens theme manager and creates a theme from settings" passes.

### VAL-DECOMP-051: Create theme
From the theme manager, clicking "New Theme" opens the editor in create mode. Saving sends `POST /api/themes`, closes editor, refreshes themes, and reloads current service if present.
Evidence: Existing test confirms POST to `/api/themes`.

### VAL-DECOMP-052: Edit theme
Clicking edit on a theme loads detail via `GET /api/themes/{id}`, opens editor in edit mode, and save sends `PUT /api/themes/{id}`.
Evidence: Editor pre-fills with theme data; save updates the theme list.

### VAL-DECOMP-053: Delete theme with confirmation
Deleting a theme shows an in-app confirmation dialog. Confirming sends `DELETE /api/themes/{id}`, refreshes themes, and reloads current service.
Evidence: Existing test "deletes a theme with confirmation from theme manager" passes.

### VAL-DECOMP-054: Theme detail parsing
`parseThemeDetail` validates `backgroundType` (solid|gradient|image), requires font properties, validates gradient colors array (≥2), and image URL.
Evidence: Unit tests for `parseThemeDetail` cover all three background types plus malformed inputs.

---

## H. Screen Management Assertions

### VAL-DECOMP-055: Screens load on mount
`GET /api/screens` is called on mount. Screens are sorted alphabetically by name.
Evidence: Screens appear sorted in the ScreenManagementPanel.

### VAL-DECOMP-056: Update screen template
Changing a screen's template sends `PUT /api/screens/{id}/template` with optimistic UI update. On failure, previous state is restored.
Evidence: Existing test "screen management updates template and name via API" passes template change.

### VAL-DECOMP-057: Rename screen
Blurring the screen name input sends `PUT /api/screens/{id}/name` with optimistic UI update. On failure, previous state is restored.
Evidence: Existing test confirms rename API call and success message.

### VAL-DECOMP-058: View templates load from API
`GET /api/view-templates` populates the template dropdown. If it fails or returns empty, `defaultViewTemplates` (Main Projector, Stage Monitor, Lyrics Only) are used.
Evidence: Template options appear in screen management dropdowns.

---

## I. Editor Modal Assertions

### VAL-DECOMP-059: Custom slides editor modal lifecycle
Opening the editor sets `customSlidesEditorOpen = true` and `document.body.style.overflow = 'hidden'`. Closing restores overflow. Editor supports adding, removing, and reordering slides.
Evidence: Body overflow is toggled; slide manipulation functions work correctly.

### VAL-DECOMP-060: Songs editor modal lifecycle
Opening the songs editor populates all fields. Sections can be added, removed, reordered, and have their type/label/lyrics changed. Section types follow `songSectionTypeOrder`.
Evidence: Editor renders with correct fields; all section manipulation callbacks function.

### VAL-DECOMP-061: Only one modal open blocks body scroll
The `$effect` that sets `document.body.style.overflow = 'hidden'` fires when any of `customSlidesEditorOpen`, `songsEditorOpen`, `themeManagerOpen`, `pendingConfirmationOpen`, or `loadDialogOpen` is true.
Evidence: Opening any modal sets overflow hidden; closing restores it; unmount cleanup removes it.

---

## J. Confirmation Dialog Assertions

### VAL-DECOMP-062: Confirmation dialog renders correct copy per action type
Each `PendingConfirmationAction` type maps to specific title, message, and confirm label:
- `remove-service-item` → "Confirm service item removal" / "Remove"
- `delete-custom-slides` → "Confirm custom slide deletion" / "Delete"
- `delete-song` → "Confirm song deletion" / "Delete"
- `delete-image` → "Confirm image deletion" / "Delete"
- `delete-media` → "Confirm media deletion" / "Delete"
- `delete-theme` → "Confirm theme deletion" / "Delete"

Evidence: Confirmation dialog text matches the action type for each CRUD operation.

### VAL-DECOMP-063: Dismiss and confirm actions work
Dismissing sets `pendingConfirmationAction = null` without side effects. Confirming dispatches the correct async handler and clears the action.
Evidence: Cancel returns to previous state; confirm triggers the delete/remove API call.

---

## K. Keyboard Shortcuts Assertions

### VAL-DECOMP-064: Ctrl+S / Cmd+S saves current service
A global `keydown` listener on `window` intercepts `Ctrl+S` (or `Cmd+S` on Mac), prevents default, and calls `saveCurrentService()`.
Evidence: Existing test "Ctrl+S triggers save shortcut" passes.

### VAL-DECOMP-065: Escape closes modals
Pressing Escape while a modal overlay is focused closes the load dialog, confirmation dialog, or theme manager (unless a save is in progress).
Evidence: `onkeydown` handlers on overlays check for `event.key === "Escape"` and call close functions.

---

## L. Reactivity / State Module Assertions

### VAL-DECOMP-066: Derived state recalculates correctly
All `$derived` values must recalculate when their dependencies change:
- `pendingConfirmationOpen` depends on `pendingConfirmationCopy`
- `serviceDialogsOpen` depends on `loadDialogOpen`
- `themeManagerState` depends on `themes`, loading flags, editor state
- `wsProtocol` / `wsUrl` depend on `location`
- `isConnected` depends on `connectionStatus`

Evidence: Changing a dependency triggers the derived value to update; components re-render accordingly.

### VAL-DECOMP-067: State modules export reactive accessors
Each state module (websocket, service, live-engine, etc.) must export reactive getters and mutation functions that work with Svelte 5's reactivity system. Components consuming this state must re-render when it changes.
Evidence: Modifying state in a module causes dependent components to update without manual subscription.

### VAL-DECOMP-068: $effect cleanup runs on unmount
The main `$effect` that initializes plugins, themes, screens, WebSocket, and keydown listener must return a cleanup function that:
1. Clears the reconnect timer
2. Removes the keydown listener
3. Closes the WebSocket

Evidence: After component destruction, no timers fire and no event listeners remain.

---

## M. Existing Test Suite Assertions

### VAL-DECOMP-069: All existing component tests pass
All 11 `*.vitest.ts` test files in `$lib/components/` must pass without modification to their assertions (test files themselves may need import path updates).
Evidence: `vitest run` reports all component tests passing.

### VAL-DECOMP-070: Page-level integration tests pass
All tests in `src/test/page-shell.vitest.ts` must pass. These cover:
- Shell region rendering + WebSocket connection
- Service creation from toolbar
- WebSocket live state → preview pane
- Song search stale response handling
- Image upload retry/rollback
- Temporary image add-to-service blocking
- Image group CRUD
- Media upload/delete/playback controls
- Screen template + name updates
- Screen list refresh on WS events
- Custom slide delete + edge cases (still visible, refresh failure)
- Theme manager open/create/delete
- Load dialog + preview + load flow
- Save service + confirmation
- Ctrl+S shortcut

Evidence: `vitest run` reports all page-shell tests passing.

### VAL-DECOMP-071: No test regressions from import path changes
If component or state module paths change during decomposition, all test import paths must be updated to match. No test should fail due to unresolved imports.
Evidence: TypeScript compilation succeeds; `vitest run` has zero import-related failures.

---

## N. New Characterization Test Assertions

### VAL-DECOMP-072: State module unit tests for websocket.svelte.ts
New tests verify:
- `connectWebSocket()` creates a socket with correct URL params
- `scheduleReconnect()` sets a timer and retries
- `handleSocketMessage()` dispatches `live:state` and `display:*` events correctly
- Cleanup closes socket and clears timer

Evidence: `websocket.svelte.vitest.ts` exists and passes.

### VAL-DECOMP-073: State module unit tests for service.svelte.ts
New tests verify:
- `createService()` calls POST and loads the result
- `loadService()` parses items and updates selection
- `addItemToService()` handles ensureService, temp ID blocking, and title resolution
- `moveServiceItem()` sends reorder payload
- `removeServiceItem()` uses snapshot restore on failure
- `saveCurrentService()` and `confirmLoadService()` work end-to-end

Evidence: `service.svelte.vitest.ts` exists and passes.

### VAL-DECOMP-074: State module unit tests for live-engine.svelte.ts
New tests verify:
- `callLiveAction()` sends correct method/payload and parses response
- `handleGoLive()` validates prerequisites
- Navigation (prev/next) and blank show guidance when not live
- Media playback normalizes media IDs
- Transition change updates state

Evidence: `live-engine.svelte.vitest.ts` exists and passes.

### VAL-DECOMP-075: State module unit tests for library.svelte.ts
New tests verify:
- `loadCustomSlidesLibrary()`, `loadSongsLibrary()`, `loadImagesLibrary()`, `loadMediaLibrary()` parse responses and update state
- `refreshLibraryItems()` merges new plugins with existing items
- `apply*LibraryItems()` updates both items and `contentTitleById`
- `remove*LibraryItem()` returns previous state for rollback
- Sequence numbers prevent stale response application

Evidence: `library.svelte.vitest.ts` exists and passes.

### VAL-DECOMP-076: State module unit tests for themes.svelte.ts
New tests verify:
- `loadThemes()` parses theme summaries
- `saveThemeFromEditor()` handles create vs edit mode
- `confirmDeleteTheme()` refreshes after delete
- Error states are correctly propagated

Evidence: `themes.svelte.vitest.ts` exists and passes.

### VAL-DECOMP-077: State module unit tests for editors.svelte.ts
New tests verify:
- `openCreateCustomSlidesEditor()` / `openEditCustomSlidesEditor()` set correct modes
- `saveCustomSlidesEditor()` validates title + slides
- Songs editor section manipulation (add, remove, reorder, type change)
- `saveSongsEditor()` validates title + sections with lyrics

Evidence: `editors.svelte.vitest.ts` exists and passes.

### VAL-DECOMP-078: Utility function unit tests
New tests for all extracted utility functions:
- `generateUUID()` returns valid UUID v4 format
- `normalizeMediaId()` handles strings, nulls, prefixed IDs
- `parseIncomingState()` handles all valid/invalid payloads
- All `parse*` functions handle malformed input gracefully
- `formatSectionTypeLabel()` handles hyphenated types
- `isTempLibraryId()` identifies temp prefixes

Evidence: `utils/*.vitest.ts` files exist and pass.

---

## O. Build & Type Safety Assertions

### VAL-DECOMP-079: TypeScript compilation succeeds
`tsc --noEmit` (or equivalent project typecheck) completes with zero errors across the control-panel package.
Evidence: `bun run typecheck` or `tsc --noEmit` exits 0.

### VAL-DECOMP-080: Svelte check passes
`svelte-check` (if configured) reports no errors or warnings for the control-panel package.
Evidence: `svelte-check` exits 0.

### VAL-DECOMP-081: No unused exports in state modules
State module exports should all be consumed by at least one component or test. No dead exports.
Evidence: Static analysis or manual review confirms all exports are imported somewhere.

---

## P. CSS / Layout Assertions

### VAL-DECOMP-082: Grid layout preserved
The main `.layout` grid with areas `library / service / preview / screens / controls` must be preserved exactly. Responsive breakpoints at 1100px and 760px must still apply.
Evidence: Visual inspection at desktop, tablet, and mobile widths shows identical layout to before decomposition.

### VAL-DECOMP-083: Global styles preserved
`:global(html, body)` styles and `:global(*)` box-sizing reset must remain. Either in +page.svelte or a shared stylesheet.
Evidence: Page background, font family, and color scheme are identical.

### VAL-DECOMP-084: Overlay z-index stacking order preserved
Modal overlays must maintain: confirm (z-40) > service-load (z-35) > theme-manager (z-30) > editor (z-20).
Evidence: Opening multiple overlays shows correct stacking.

---

## Q. Edge Case / Robustness Assertions

### VAL-DECOMP-085: Concurrent operation guards preserved
All "guard" patterns must survive decomposition:
- `if (customSlidesSaving) return;`
- `if (songsSaving) return;`
- `if (removingServiceItemId) return;`
- `if (themeManagerSaving) return;`
- `if (updatingScreenTemplateId) return;`
- `if (renamingScreenId) return;`
- `if (creatingImageGroup) return;`
- `if (assigningImageId) return;`
- `if (transitionUpdating) return;`
- `if (mediaPlaybackUpdating) return;`
- etc.

Evidence: Double-clicking action buttons during async operations does not trigger duplicate API calls.

### VAL-DECOMP-086: API error messages propagated to serviceMessage
All `catch` blocks that set `serviceMessage` must continue to work. Error message formatting via `parseErrorMessage` must be preserved.
Evidence: Simulating API failures shows user-facing error messages in the service message area.

### VAL-DECOMP-087: Optimistic UI rollback on failure
All operations with optimistic updates (screen template/name change, image group assignment, service item removal) must restore previous state on API failure.
Evidence: After a simulated 500 response, the UI reverts to the pre-optimistic state.

### VAL-DECOMP-088: readJsonSafely handles edge cases
The `readJsonSafely` utility must handle: bodyUsed responses, empty bodies, non-JSON text, clone failures.
Evidence: Unit tests cover all branches of `readJsonSafely`.
