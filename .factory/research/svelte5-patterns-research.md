# Svelte 5 (Runes) Patterns Research

_Last updated: 2026-02-27_

## Key Decisions
- Use SvelteKit in SPA mode (`ssr=false`, adapter-static) for file-based routing + layouts
- Runes-first state management ($state, $derived, $effect)
- Snippet/render pattern (replaces slots from Svelte 4)
- Vitest + @testing-library/svelte for component testing

## Runes API Quick Reference

```ts
let x = $state(initial)           // mutable reactive state
let y = $derived(expression)      // computed value (NOT $effect)
let y2 = $derived.by(() => expr)  // complex computed
$effect(() => { /* side effects only */ return () => cleanup })
let { prop = $bindable(fallback) } = $props()
$state.raw(...)      // non-deep-reactive
$state.snapshot(...) // snapshot for comparison
```

## SvelteKit SPA Config

```ts
// src/routes/+layout.ts
export const ssr = false;
```

```js
// svelte.config.js
import adapter from '@sveltejs/adapter-static';
export default { kit: { adapter: adapter({ fallback: '200.html' }) } };
```

## Anti-Patterns to Avoid
- `export let foo` → use `$props()` instead
- `$:` reactive declarations → use `$derived` / `$effect`
- `$effect` for derived state → use `$derived`
- `createEventDispatcher` → use callback props
- `<slot />` → use `{@render children?.()}`

## WebSocket Pattern

```svelte
<script lang="ts">
  let status = $state<'idle'|'connecting'|'open'|'closed'>('idle');
  $effect(() => {
    const ws = new WebSocket(url);
    ws.onopen = () => status = 'open';
    ws.onclose = () => status = 'closed';
    return () => ws.close();
  });
</script>
```

## Snippet/Render Pattern

```svelte
{#snippet row(item)}
  <div>{item.title}</div>
{/snippet}
{@render row(item)}
```

Children: `{@render children?.()}`

## Testing Setup
- Vitest with `environment: 'jsdom'`
- `@testing-library/svelte` + `@testing-library/jest-dom`
- Use `.svelte.test.ts` for rune-using test modules
- Use `flushSync` for deterministic effect timing
