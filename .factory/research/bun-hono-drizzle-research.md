# Bun Monorepo + Hono + Drizzle(SQLite) + WebSockets

_Last updated: 2026-02-27_

## 1) What this report covers

This report summarizes current practical patterns for building a Bun-based monorepo that uses:

- **Bun workspaces** for multi-package organization
- **Hono** as the HTTP framework on Bun
- **Drizzle ORM + SQLite (bun:sqlite)** for data
- **WebSockets** for real-time collaboration/control
- **bun test** for tests/mocks/coverage

It focuses on implementation-facing details for a church presentation software project (low-latency real-time updates, deterministic builds, and simple local deployment).

---

## 2) Bun monorepo workspaces (idiomatic setup)

## Idiomatic setup pattern

Use a root workspace with package-level boundaries and explicit references:

```json
{
  "name": "openlp-clone",
  "private": true,
  "workspaces": ["apps/*", "packages/*"],
  "packageManager": "bun@1.x",
  "scripts": {
    "dev:api": "bun --filter @app/api run dev",
    "test": "bun test",
    "build": "bun --filter '*' run build"
  }
}
```

Package-to-package references should use `workspace:*`:

```json
{
  "name": "@app/api",
  "dependencies": {
    "@pkg/db": "workspace:*",
    "@pkg/contracts": "workspace:*",
    "hono": "^4"
  }
}
```

### Version consistency with Bun catalogs

Use `catalog`/`catalogs` at root to avoid version drift:

```json
{
  "workspaces": {
    "packages": ["apps/*", "packages/*"],
    "catalog": {
      "hono": "^4.10.0",
      "drizzle-orm": "^1.0.0-beta"
    },
    "catalogs": {
      "testing": {
        "@types/bun": "^1.2.0"
      }
    }
  }
}
```

And reference in package manifests:

```json
{
  "dependencies": {
    "hono": "catalog:",
    "drizzle-orm": "catalog:"
  },
  "devDependencies": {
    "@types/bun": "catalog:testing"
  }
}
```

## Key commands/options

- `bun install` (all workspaces)
- `bun install --filter <pkg>` (subset)
- `bun run --filter <pkg-pattern> <script>`
- `workspace:*`, `workspace:^`, `workspace:~`

## Common pitfalls / anti-patterns

1. **Phantom dependency reliance** (importing undeclared deps) — breaks with isolated installs.
2. **Mixed ad-hoc versions across packages** — prefer catalogs.
3. **Unpinned linker strategy assumptions** — declare linker in `bunfig.toml` when strictness/compatibility matters.

```toml
[install]
linker = "isolated" # or "hoisted" if a compatibility issue requires it
```

### 2025/2026 caveat to keep in mind

There were real-world issues reported around `isolated + catalog` behavior in Bun 1.3 era for some monorepos. If you hit odd duplication/type mismatches, verify current Bun patch behavior first, then temporarily switch to `hoisted` if required for stability.

---

## 3) Hono on Bun (routing, middleware, static, WebSocket)

## Idiomatic setup pattern

Minimal Hono app for Bun:

```ts
import { Hono } from "hono";

const app = new Hono();

app.get("/health", (c) => c.json({ ok: true }));

export default app;
```

Run with Bun dev script:

```json
{
  "scripts": {
    "dev": "bun run --hot src/index.ts"
  }
}
```

## Routing and middleware patterns

- Use route grouping (`app.route('/v1', subApp)`) for module boundaries.
- Register middleware in desired order; Hono executes in registration order.
- Keep fallback (`*`) routes last.

```ts
app.use("*", loggerMiddleware);
app.route("/slides", slidesRoutes);
app.get("*", (c) => c.text("Not Found", 404));
```

## Static file serving on Bun

Use Bun adapter middleware:

```ts
import { Hono } from "hono";
import { serveStatic } from "hono/bun";

const app = new Hono();

app.use("/assets/*", serveStatic({ root: "./public" }));
app.use("/favicon.ico", serveStatic({ path: "./public/favicon.ico" }));
```

Useful options seen in Bun/Hono docs:

- `root`, `path`
- `rewriteRequestPath`
- `mimes`
- `onFound`, `onNotFound`
- `precompressed`

## WebSocket with Hono helper

Use `upgradeWebSocket` and export the adapter websocket handler:

```ts
import { Hono } from "hono";
import { upgradeWebSocket, websocket } from "hono/bun";

const app = new Hono();

app.get(
  "/ws",
  upgradeWebSocket((c) => ({
    onOpen(_evt, ws) {
      ws.send("connected");
    },
    onMessage(evt, ws) {
      ws.send(`echo:${evt.data}`);
    },
    onClose() {}
  }))
);

export default {
  fetch: app.fetch,
  websocket,
};
```

## Common pitfalls / anti-patterns

1. **Header-mutating middleware on WebSocket upgrade route** can conflict (`immutable headers` errors). Keep WS route middleware minimal and explicit.
2. **Route ordering mistakes** (`*` too early) shadow specific routes.
3. **Older Hono+Bun TS type mismatches** were reported in some versions; pin/upgrade Hono if WebSocket typings look inconsistent.

---

## 4) Drizzle ORM + SQLite on Bun

## Idiomatic setup pattern

Prefer `drizzle-orm/bun-sqlite` with Bun’s native `bun:sqlite` driver.

```ts
// packages/db/src/client.ts
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";

const sqlite = new Database("data/app.sqlite");
export const db = drizzle(sqlite);
```

Schema definition:

```ts
// packages/db/src/schema.ts
import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";

export const songs = sqliteTable("songs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  key: text("key"),
});
```

Drizzle kit config:

```ts
// drizzle.config.ts
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./packages/db/src/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: "./data/app.sqlite" },
});
```

Migration apply script:

```ts
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { Database } from "bun:sqlite";

const db = drizzle(new Database("data/app.sqlite"));
migrate(db, { migrationsFolder: "./drizzle" });
```

## Query patterns

```ts
import { eq } from "drizzle-orm";
import { db } from "./client";
import { songs } from "./schema";

await db.insert(songs).values({ title: "Amazing Grace", key: "G" });
const all = await db.select().from(songs);
await db.update(songs).set({ key: "A" }).where(eq(songs.id, 1));
await db.delete(songs).where(eq(songs.id, 1));
```

Drizzle with Bun SQLite also supports sync-style methods (`all/get/values/run`) when using sync flow.

## Common pitfalls / anti-patterns

1. **Using `push` as production migration strategy** — okay for rapid local iteration, not ideal for controlled production history.
2. **Driver confusion (`bun-sql` vs `bun-sqlite`)** — for SQLite file DB on Bun, prefer `bun-sqlite` path.
3. **Beta-version tool mismatch** — a reported migrate-dialect bug existed in one beta line and was fixed in later beta; keep drizzle-orm/drizzle-kit aligned.

---

## 5) Bun native WebSockets (Bun.serve) vs Hono helper

## Core Bun API signatures (important)

```ts
const server = Bun.serve({
  fetch(req, server) {
    if (new URL(req.url).pathname === "/ws" && server.upgrade(req, {
      data: { userId: "u1" },
      headers: { "Set-Cookie": "sid=..." }
    })) return;
    return new Response("ok");
  },
  websocket: {
    open(ws) {},
    message(ws, msg) {},
    close(ws, code, reason) {},
    drain(ws) {},
    error(ws, err) {},
    idleTimeout: 120,
    maxPayloadLength: 16 * 1024 * 1024,
    perMessageDeflate: true,
    backpressureLimit: 1024 * 1024,
    publishToSelf: false,
  },
});
```

Important primitives:

- `server.upgrade(req, { data, headers })`
- `server.publish(topic, data)`
- `ws.subscribe(topic)`, `ws.unsubscribe(topic)`, `ws.publish(topic, data)`
- `ws.send(data, compress?)` returns backpressure status/bytes

## Hono helper vs native Bun: practical trade-off

### Use Hono helper when:

- Most traffic is HTTP routes/middleware and WS is one route among many.
- You want a unified framework model (`app.get`, validators, shared context patterns).

### Use native Bun.serve directly when:

- WebSocket throughput and low-level control dominate.
- You need tight control over backpressure handling, topic publish behavior, and socket lifecycle details.

## Common pitfalls / anti-patterns

1. **Ignoring backpressure return values from `ws.send()`** in high-fanout rooms.
2. **Using per-connection closure-heavy patterns** that fight Bun’s single handler-object design.
3. **Forgetting topic lifecycle cleanup** on close/unsubscribe.

---

## 6) Bun test runner (bun test) for this stack

## Idiomatic setup pattern

Bun test works out-of-the-box for TS/JS test files:

- `*.test.ts`, `*.spec.ts`, etc.
- `bun test` to run all

Example:

```ts
import { test, expect } from "bun:test";

test("health", async () => {
  expect(2 + 2).toBe(4);
});
```

## High-value config options (`bunfig.toml`)

```toml
[test]
root = "packages"
preload = ["./test/setup.ts"]
timeout = 10000
coverage = true
coverageReporter = ["text", "lcov"]
coverageDir = "./coverage"
retry = 1

[test.reporter]
junit = "./reports/junit.xml"
```

Useful CLI:

- `bun test --watch`
- `bun test --coverage --coverage-reporter lcov`
- `bun test --preload ./test/setup.ts`
- `bun test --concurrent --max-concurrency 8`
- `bun test --test-name-pattern "ws"`

## Mocking/spying patterns

- `mock(fn)` / `jest.fn()` / `vi.fn()`
- `spyOn(obj, "method")`
- `mock.module("./dep", factory)`
- `mock.clearAllMocks()` and `mock.restore()`

Important behavior: if you mock a module **after** it was already imported, initial side effects have already happened. Use preload for pre-import mocks.

## Common pitfalls / anti-patterns

1. **No preload for global mocks/env** → flaky or inconsistent tests.
2. **Enabling broad concurrency on stateful DB tests** without isolation.
3. **Relying on glob file filters in positional args** (Bun test path filtering is not full glob pattern matching in positional filters).

---

## 7) How these technologies compose in one monorepo

## Recommended package boundaries

```text
apps/
  api/                  # Hono app + WS endpoints
  desktop-controller/   # optional operator UI client
packages/
  db/                   # Drizzle schema, client, migrations utils
  contracts/            # shared DTOs/event payload types
  realtime/             # WS topic names, message codecs
  test-utils/           # bun:test preload helpers/mocks
drizzle/                # SQL migration files + meta
```

## Composition pattern for church presentation software

- **Hono** handles HTTP admin/control APIs and static control UI hosting.
- **WebSocket** channel handles low-latency commands/events:
  - `presentation:state`
  - `presentation:slide`
  - `presentation:media`
- **Drizzle+SQLite** stores persistent state:
  - songs, service plans, slides, themes, media metadata.
- **Bun workspace** keeps contracts/types centralized (`@pkg/contracts`) so API, WS, and operator clients stay in sync.

## Minimal integration sketch

```ts
// apps/api/src/index.ts
import { Hono } from "hono";
import { upgradeWebSocket, websocket } from "hono/bun";
import { db } from "@pkg/db";
import { serviceItems } from "@pkg/db/schema";

const app = new Hono();

app.get("/api/items", async (c) => {
  const items = await db.select().from(serviceItems);
  return c.json(items);
});

app.get("/ws", upgradeWebSocket(() => ({
  onMessage(evt, ws) {
    // decode command, apply DB update, emit state update
    ws.send(`ack:${evt.data}`);
  },
})));

export default { fetch: app.fetch, websocket };
```

---

## 8) Practical “do this / avoid this” checklist

## Do this

- Use `workspace:*` for local package links.
- Centralize shared dependency versions with catalogs.
- Keep WS payload contracts in a shared package.
- Use migration files for anything beyond quick local prototyping.
- Add Bun test preload for global setup/mocks.

## Avoid this

- Implicit cross-package dependency imports.
- Keeping wildcard fallback routes above specific routes.
- Combining heavy header-mutating middleware directly on WS upgrade route.
- Shipping production schema changes via ad-hoc `push` only.

---

## 9) Source paper trail

Primary sources used:

1. Bun workspaces docs: https://bun.com/docs/pm/workspaces
2. Bun catalogs docs: https://bun.com/docs/pm/catalogs
3. Bun isolated installs docs: https://bun.com/docs/pm/isolated-installs
4. Bun WebSockets runtime docs: https://bun.com/docs/runtime/http/websockets
5. Bun pub/sub WebSocket guide: https://bun.com/docs/guides/websocket/pubsub
6. Bun test runner docs: https://bun.com/docs/test
7. Bun test configuration docs: https://bun.com/docs/test/configuration
8. Bun test mocks docs: https://bun.com/docs/test/mocks
9. Bun + Hono ecosystem guide: https://bun.com/docs/guides/ecosystem/hono
10. Hono getting started on Bun: https://hono.dev/docs/getting-started/bun
11. Hono WebSocket helper docs: https://hono.dev/docs/helpers/websocket
12. Hono routing API docs: https://hono.dev/docs/api/routing
13. Drizzle Bun SQLite get-started: https://orm.drizzle.team/docs/get-started/bun-sqlite-new
14. Drizzle Bun SQLite connect: https://orm.drizzle.team/docs/connect-bun-sqlite
15. Bun + Drizzle guide: https://bun.com/docs/guides/ecosystem/drizzle
16. Bun issue (isolated/catalog monorepo caveats): https://github.com/oven-sh/bun/issues/23615
17. Drizzle issue (sqlite migrate bug in specific beta): https://github.com/drizzle-team/drizzle-orm/issues/5221
18. Hono issue (older Bun websocket typing mismatch): https://github.com/honojs/hono/issues/3553
