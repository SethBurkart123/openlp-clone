# DX Foundation — Validation Contract Assertions

---

## First-Time Setup & Onboarding

### VAL-DX-001: init.sh uses dynamic path resolution
`init.sh` must not contain any hardcoded absolute user paths (e.g., `/Users/sethburkart/...`). It must resolve the project root dynamically (e.g., via `$(dirname "$0")/..`, `$PWD`, or equivalent) so that any developer on any machine can run it successfully. **Pass:** `grep` for absolute `/Users/` paths returns zero matches in `init.sh`. **Fail:** Any hardcoded user-specific path is present.
Evidence: `grep -c '/Users/' .factory/init.sh` returns 0.

### VAL-DX-002: `bun run setup` script exists and runs first-time initialization
The root `package.json` defines a `"setup"` script that performs first-time project setup (at minimum: `bun install`, create `data/` directory, run DB migrations). Running `bun run setup` from a clean clone (after `bun install`) completes without error. **Pass:** `bun run setup` exits with code 0 and the `data/` directory and `data/app.sqlite` exist afterward. **Fail:** The script is missing, exits non-zero, or leaves the environment in a non-functional state.
Evidence: Check `package.json` for `"setup"` script; run it in a clean state and verify exit code and artifacts.

### VAL-DX-003: `bun install` succeeds without errors on a fresh clone
Running `bun install` from the repo root resolves all workspace dependencies and exits cleanly. **Pass:** Exit code 0, no unresolved peer dependency errors, `node_modules` populated. **Fail:** Non-zero exit or unresolved dependency errors.
Evidence: Run `bun install` from repo root in a clean environment and capture exit code + stderr.

### VAL-DX-004: init.sh is executable and runs end-to-end without error
The `init.sh` script has the executable bit set and completes successfully when run from any working directory. **Pass:** `ls -la .factory/init.sh` shows `x` permission bits, and `bash .factory/init.sh` exits with code 0. **Fail:** Not executable or exits non-zero.
Evidence: Check file permissions; execute and verify exit code.

---

## Turborepo Integration & Unified Dev Command

### VAL-DX-005: turbo.json exists with pipeline configuration
A `turbo.json` file exists at the repo root defining a Turborepo pipeline with at least `dev`, `build`, `typecheck`, `test`, and `lint` tasks. **Pass:** `turbo.json` exists, is valid JSON, and contains a `pipeline` (or `tasks` for Turbo v2+) object with the listed task names. **Fail:** File missing, malformed, or missing any of the required tasks.
Evidence: Read and parse `turbo.json`; verify required task keys exist.

### VAL-DX-006: `bun run dev` starts ALL services concurrently via TUI
Running `bun run dev` from the repo root starts both the server (port 4100) and control panel (port 4101) — and any other required services — concurrently in a single terminal process. **Pass:** After running `bun run dev`, both `http://localhost:4100/health` and `http://localhost:4101` respond successfully within 30 seconds. **Fail:** Only one service starts, or the developer must open a second terminal.
Evidence: Run `bun run dev`, then `curl -sf http://localhost:4100/health` and `curl -sf http://localhost:4101` both return 200.

### VAL-DX-007: TUI dev mode shows separate log panes per service
When `bun run dev` launches in TUI mode, the developer can visually distinguish log output from different services (e.g., server vs. control-panel) in separate panes or labeled sections. **Pass:** The TUI renders at least two visually separated areas with service-identifying labels (e.g., "server", "control-panel"). **Fail:** All logs are interleaved in a single undifferentiated stream.
Evidence: Screenshot or terminal capture of the TUI showing labeled panes; or automated check that output includes service-prefixed labels.

### VAL-DX-008: Turborepo is declared as a dev dependency
`turbo` (or `@turbo/gen`) is listed in the root `package.json` `devDependencies`. **Pass:** `turbo` appears in root `devDependencies`. **Fail:** Missing.
Evidence: Inspect root `package.json` `devDependencies`.

---

## Selective Service Execution

### VAL-DX-009: Developer can run only the server with a single command
A documented command (e.g., `bun run dev --filter server` or `bun run dev:server`) starts only the backend server without the control panel. **Pass:** Running the command starts port 4100 only; port 4101 does not respond. **Fail:** No such command is documented or functional, or it starts extra services.
Evidence: Run the filtered command; verify port 4100 responds and port 4101 does not.

### VAL-DX-010: Developer can run only the control panel with a single command
A documented command starts only the SvelteKit control panel dev server. **Pass:** Running the command starts port 4101; port 4100 does not respond. **Fail:** Command missing or non-functional.
Evidence: Run the filtered command; verify port 4101 responds and port 4100 does not.

---

## Root-Level Script Completeness

### VAL-DX-011: `bun run typecheck` runs type checks across ALL workspace packages
Running `bun run typecheck` from the repo root invokes TypeScript checking for every package (core, server, display, control-panel, and all plugins). **Pass:** Exit code 0 and output references all workspace packages. **Fail:** Any package is skipped or the command errors.
Evidence: Run `bun run typecheck` and verify output mentions each workspace package; confirm exit code 0.

### VAL-DX-012: `bun run test` executes tests across ALL workspace packages
Running `bun run test` from the repo root discovers and runs tests in all packages that have them (server, control-panel, plugins). **Pass:** Test runner output shows test suites from multiple packages; exit code 0 (or expected failures are documented). **Fail:** Only one package's tests run, or the command fails to discover tests.
Evidence: Run `bun run test`; check output for multi-package test execution.

### VAL-DX-013: `bun run lint` runs linting/type checks from root
Running `bun run lint` from the repo root performs code quality checks. **Pass:** Command exists in root `package.json`, runs without unhandled errors, and checks code across workspace packages. **Fail:** Script missing or only checks a single package.
Evidence: Inspect root `package.json` for `"lint"` script; run it and verify multi-package coverage.

### VAL-DX-014: `bun run build` produces build artifacts for all buildable packages
A root `"build"` script exists that builds production artifacts for packages that support it (at minimum: control-panel). **Pass:** `bun run build` exits code 0 and produces output in `packages/control-panel/build/` (or equivalent). **Fail:** No root build script or it fails.
Evidence: Check root `package.json` for `"build"`; run it and verify build output directories.

---

## README Quality & Accuracy

### VAL-DX-015: README contains a Quick Start section with single-command dev startup
The README documents a Quick Start flow where a new developer can go from clone to running with minimal steps. The Quick Start must reference a single `bun run dev` command (not two separate terminals). **Pass:** README contains a "Quick Start" heading with instructions that include `bun run dev` as the primary dev startup command. **Fail:** Quick Start is missing, requires multiple manual terminal commands, or references outdated commands.
Evidence: Read `README.md`; search for Quick Start heading and `bun run dev` instruction.

### VAL-DX-016: README documents all root-level scripts in a commands table
The README includes a table (or structured list) documenting available root-level commands (at minimum: `dev`, `test`, `typecheck`, `lint`, `build`, `setup`). Each entry includes the command and a brief description. **Pass:** A commands reference section exists with ≥6 documented commands. **Fail:** Missing, incomplete, or significantly outdated.
Evidence: Scan README.md for a commands section; count entries and verify accuracy against `package.json`.

### VAL-DX-017: README architecture section accurately reflects current package structure
The README's architecture section lists all workspace packages with correct names and descriptions. **Pass:** Every directory under `packages/` and `packages/plugins/` is mentioned with an accurate one-line description. **Fail:** Any package is missing or described incorrectly.
Evidence: Compare README architecture section with `ls packages/ packages/plugins/`.

### VAL-DX-018: README prerequisites are accurate and sufficient
The README's prerequisites section lists all required tools with version guidance (at minimum: Bun). **Pass:** A developer following only the listed prerequisites can successfully complete the Quick Start. **Fail:** Missing prerequisites that would cause setup failure.
Evidence: Follow prerequisites section on a clean machine; verify no unlisted tools are needed.

### VAL-DX-019: README Quick Start instructions work end-to-end without modification
Following the README Quick Start from a fresh clone — every command as documented — results in a working development environment. **Pass:** All documented commands succeed; server and control panel are accessible. **Fail:** Any step fails or requires undocumented modification.
Evidence: Execute each Quick Start step verbatim in order; verify final state.

---

## CONTRIBUTING.md

### VAL-DX-020: CONTRIBUTING.md exists at repo root
A `CONTRIBUTING.md` file exists at the repository root. **Pass:** File exists and is non-empty (>100 characters). **Fail:** File missing or empty.
Evidence: `ls -la CONTRIBUTING.md` and `wc -c CONTRIBUTING.md`.

### VAL-DX-021: CONTRIBUTING.md includes PR guidelines
The CONTRIBUTING.md document includes a section on pull request expectations (e.g., description requirements, review process, CI checks). **Pass:** A section with heading containing "Pull Request" or "PR" exists with at least 3 actionable guidelines. **Fail:** PR section missing or has fewer than 3 guidelines.
Evidence: Search CONTRIBUTING.md for PR-related heading; count guidelines.

### VAL-DX-022: CONTRIBUTING.md includes branch naming conventions
The CONTRIBUTING.md specifies branch naming conventions (e.g., `feature/`, `fix/`, `chore/` prefixes). **Pass:** A section describes branch naming patterns with at least 2 example prefixes. **Fail:** No branch convention guidance.
Evidence: Search CONTRIBUTING.md for "branch" references and naming patterns.

### VAL-DX-023: CONTRIBUTING.md includes "How to Add" guides
The CONTRIBUTING.md includes practical guides for common extension points — at minimum, how to add a new plugin. **Pass:** A "How to Add" section (or similar) exists covering plugin creation with step-by-step instructions. **Fail:** No guide for extending the system.
Evidence: Search CONTRIBUTING.md for "how to add", "new plugin", or "adding a" patterns.

### VAL-DX-024: CONTRIBUTING.md includes development workflow documentation
The CONTRIBUTING.md describes the local development workflow: how to set up, run, test, and submit changes. **Pass:** Contains setup instructions, test instructions, and submission workflow. **Fail:** Missing any of the three areas.
Evidence: Check for setup, testing, and submission sections.

---

## Error Handling & Edge Cases

### VAL-DX-025: `bun run dev` provides a clear error if port is already in use
If port 4100 or 4101 is already occupied when `bun run dev` is run, the developer sees a clear, actionable error message identifying which port is blocked. **Pass:** Error message includes the port number and a suggestion (e.g., "port 4100 already in use"). **Fail:** Silently fails, hangs, or shows a cryptic stack trace.
Evidence: Occupy port 4100 with a dummy listener, run `bun run dev`, and inspect output.

### VAL-DX-026: Database migrations run idempotently
Running DB migrations multiple times (via `bun run setup` or the migration script) does not error on subsequent runs. **Pass:** Running the migration command twice in succession both exit code 0. **Fail:** Second run errors due to "already exists" or similar.
Evidence: Run migration twice; verify both complete successfully.

### VAL-DX-027: `data/` directory is gitignored
The `data/` directory (containing `app.sqlite` and runtime data) is listed in `.gitignore` so developers don't accidentally commit database files. **Pass:** `data/` or `data/*` appears in `.gitignore`. **Fail:** Not gitignored.
Evidence: `grep 'data' .gitignore`.

---

## Cross-Platform & Robustness

### VAL-DX-028: No hardcoded paths in any developer-facing scripts
No scripts referenced in `package.json`, `services.yaml`, or `.factory/init.sh` contain hardcoded absolute user paths. **Pass:** Searching all script definitions for `/Users/` or `/home/` patterns returns zero matches (excluding node_modules). **Fail:** Any hardcoded user path found.
Evidence: `grep -r '/Users/\|/home/' package.json .factory/init.sh .factory/services.yaml` returns empty.

### VAL-DX-029: Workspace package references are consistent
All `workspace:*` references in package.json files resolve correctly — every referenced workspace package exists and exports what consumers expect. **Pass:** `bun install` resolves all workspace links without warnings; `bun run typecheck` passes. **Fail:** Unresolved workspace references or type errors from missing exports.
Evidence: Run `bun install` then `bun run typecheck`; verify both pass cleanly.

### VAL-DX-030: services.yaml accurately reflects available services
The `.factory/services.yaml` file lists all runnable services with correct ports, start commands, and healthcheck URLs. **Pass:** Every service in `services.yaml` can be started with its listed command and its healthcheck URL returns 200. **Fail:** Any service command fails or healthcheck is wrong.
Evidence: For each service in `services.yaml`, run start command and curl healthcheck URL.

---

## Developer Discoverability

### VAL-DX-031: Root package.json lists all scripts a developer would need
The root `package.json` scripts object includes at minimum: `dev`, `build`, `test`, `typecheck`, `lint`, `setup`. **Pass:** All six script names present. **Fail:** Any missing.
Evidence: Parse root `package.json` and verify script keys.

### VAL-DX-032: `bun run` with no arguments shows available scripts
Running `bun run` (no arguments) from the repo root lists all available scripts so a developer can discover commands. **Pass:** Output includes the names of all root scripts. **Fail:** Errors or shows no scripts.
Evidence: Run `bun run` and verify script names appear in output.

### VAL-DX-033: README links to CONTRIBUTING.md
The README includes a visible link or reference directing contributors to `CONTRIBUTING.md`. **Pass:** README contains a markdown link to `CONTRIBUTING.md` or a "Contributing" section that references it. **Fail:** No mention of CONTRIBUTING.md in README.
Evidence: Search README.md for "CONTRIBUTING" or "contributing" references.
