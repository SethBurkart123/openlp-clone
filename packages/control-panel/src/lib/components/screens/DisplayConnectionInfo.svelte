<script lang="ts">
  import { getDisplayUrl, copyToClipboard } from "$lib/utils/display-url";

  interface Props {
    /** Compact mode hides the heading and instructions (used inside the TopNav popover). */
    compact?: boolean;
  }

  let { compact = false }: Props = $props();

  const displayUrl = $derived(getDisplayUrl());

  let qrDataUrl = $state<string | null>(null);
  let copied = $state(false);
  let copyTimer: ReturnType<typeof setTimeout> | null = null;

  $effect(() => {
    const url = displayUrl;
    let cancelled = false;

    void import("qrcode")
      .then(({ toDataURL }) =>
        toDataURL(url, {
          width: 180,
          margin: 2,
          color: { dark: "#f8fafc", light: "#020617" }
        })
      )
      .then((dataUrl) => {
        if (!cancelled) {
          qrDataUrl = dataUrl;
        }
      })
      .catch(() => {
        if (!cancelled) {
          qrDataUrl = null;
        }
      });

    return () => {
      cancelled = true;
    };
  });

  const handleCopy = async () => {
    const success = await copyToClipboard(displayUrl);

    if (success) {
      copied = true;

      if (copyTimer) {
        clearTimeout(copyTimer);
      }

      copyTimer = setTimeout(() => {
        copied = false;
        copyTimer = null;
      }, 2000);
    }
  };

  const handleOpenDisplay = () => {
    window.open(displayUrl, "_blank", "noopener,noreferrer");
  };
</script>

<div class="display-connection" class:compact>
  {#if !compact}
    <h3 class="heading">Connect a Display</h3>
    <p class="instructions">
      Open this URL on any device on your network to show the display output.
    </p>
  {/if}

  <div class="url-row">
    <code class="url-text" title={displayUrl}>{displayUrl}</code>
    <button type="button" class="copy-button" onclick={handleCopy} aria-label="Copy display URL">
      {copied ? "Copied!" : "Copy"}
    </button>
  </div>

  <div class="actions-row">
    <button type="button" class="open-button" onclick={handleOpenDisplay} aria-label="Open display in new tab">
      Open Display
    </button>
  </div>

  {#if qrDataUrl}
    <div class="qr-section">
      <img src={qrDataUrl} alt="QR code for display URL" class="qr-code" width="180" height="180" />
      <p class="qr-hint">Scan to connect a phone or tablet</p>
    </div>
  {/if}
</div>

<style>
  .display-connection {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }

  .heading {
    margin: 0;
    font-size: 0.95rem;
    color: #f8fafc;
  }

  .instructions {
    margin: 0;
    color: #94a3b8;
    font-size: 0.84rem;
    line-height: 1.4;
  }

  .url-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    background: #020617;
    border: 1px solid #334155;
    border-radius: 0.45rem;
    padding: 0.4rem 0.55rem;
    min-width: 0;
  }

  .url-text {
    flex: 1;
    font-family: ui-monospace, "Cascadia Code", "Fira Code", monospace;
    font-size: 0.82rem;
    color: #93c5fd;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    user-select: all;
  }

  .copy-button {
    flex-shrink: 0;
    background: #1e3a5f;
    color: #93c5fd;
    border: 1px solid #1e40af;
    border-radius: 0.35rem;
    padding: 0.25rem 0.55rem;
    font: inherit;
    font-size: 0.78rem;
    cursor: pointer;
    white-space: nowrap;
    transition: background-color 150ms ease;
  }

  .copy-button:hover {
    background: #1e40af;
  }

  .actions-row {
    display: flex;
    gap: 0.5rem;
  }

  .open-button {
    background: #1d4ed8;
    color: #f0f9ff;
    border: 1px solid #2563eb;
    border-radius: 0.45rem;
    padding: 0.4rem 0.75rem;
    font: inherit;
    font-size: 0.84rem;
    cursor: pointer;
    transition: background-color 150ms ease;
  }

  .open-button:hover {
    background: #2563eb;
  }

  .qr-section {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.35rem;
    margin-top: 0.3rem;
  }

  .qr-code {
    border-radius: 0.5rem;
    border: 1px solid #1f2937;
  }

  .qr-hint {
    margin: 0;
    color: #64748b;
    font-size: 0.76rem;
  }

  .compact .heading {
    font-size: 0.88rem;
  }

  .compact .url-row {
    padding: 0.3rem 0.45rem;
  }

  .compact .qr-code {
    width: 140px;
    height: 140px;
  }
</style>
