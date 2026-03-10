<script lang="ts">
  import type { ThemeSummary } from "$lib/types";

  interface Props {
    themes: ThemeSummary[];
    value: string | null;
    disabled?: boolean;
    onChange?: (themeId: string | null) => void;
  }

  let {
    themes,
    value,
    disabled = false,
    onChange
  }: Props = $props();

  const selectedValue = $derived.by(() => value ?? "");
</script>

<label class="theme-select">
  <span>Theme</span>
  <select
    aria-label="Theme selector"
    value={selectedValue}
    disabled={disabled}
    onchange={(event) => {
      const raw = (event.currentTarget as HTMLSelectElement).value;
      onChange?.(raw.length > 0 ? raw : null);
    }}
  >
    <option value="">Default Theme</option>
    {#each themes as theme}
      <option value={theme.id}>{theme.name}</option>
    {/each}
  </select>
</label>

<style>
  .theme-select {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    color: #cbd5e1;
    font-size: 0.75rem;
  }

  .theme-select select {
    border: 1px solid #334155;
    border-radius: 0.4rem;
    background: #0f172a;
    color: #f8fafc;
    font: inherit;
    font-size: 0.75rem;
    padding: 0.2rem 0.35rem;
  }

  .theme-select select:disabled {
    opacity: 0.65;
  }
</style>
