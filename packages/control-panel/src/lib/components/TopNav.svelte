<script lang="ts">
  import type { ControlConnectionStatus } from "$lib/types";
  import { getDisplayUrl } from "$lib/utils/display-url";

  interface Props {
    appName?: string;
    connectionStatus: ControlConnectionStatus;
    onOpenSettings?: () => void;
  }

  let {
    appName = "Worship Presenter",
    connectionStatus,
    onOpenSettings
  }: Props = $props();

  const connectionStatusLabel = $derived.by(() => {
    if (connectionStatus === "connected") {
      return "Connected";
    }

    if (connectionStatus === "reconnecting") {
      return "Reconnecting";
    }

    if (connectionStatus === "connecting") {
      return "Connecting";
    }

    return "Disconnected";
  });

  const statusClass = $derived.by(() =>
    connectionStatus === "connected" ? "status-connected" : "status-pending"
  );

  const handleConnectDisplay = () => {
    window.open(getDisplayUrl(), "_blank", "noopener,noreferrer");
  };
</script>

<header class="top-nav">
  <div class="brand">
    <h1>{appName}</h1>
    <p>WebSocket: {connectionStatusLabel}</p>
  </div>

  <div class="actions">
    <span class={`status-pill ${statusClass}`}>{connectionStatusLabel}</span>
    <button type="button" class="connect-display-button" aria-label="Connect display" onclick={handleConnectDisplay}>
      Connect Display
    </button>
    <button type="button" class="settings-button" aria-label="Open settings" onclick={() => onOpenSettings?.()}>
      Settings
    </button>
  </div>
</header>

<style>
  .top-nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.85rem 1rem;
    border-bottom: 1px solid #1f2937;
    background: #111827;
  }

  .brand h1 {
    margin: 0;
    font-size: 1.1rem;
    color: #f9fafb;
  }

  .brand p {
    margin: 0.2rem 0 0;
    color: #9ca3af;
    font-size: 0.85rem;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }

  .status-pill {
    border-radius: 999px;
    padding: 0.2rem 0.6rem;
    font-size: 0.75rem;
    border: 1px solid transparent;
  }

  .status-connected {
    color: #86efac;
    background: #052e16;
    border-color: #14532d;
  }

  .status-pending {
    color: #fcd34d;
    background: #422006;
    border-color: #78350f;
  }

  .connect-display-button {
    background: #1d4ed8;
    color: #f0f9ff;
    border: 1px solid #2563eb;
    border-radius: 0.5rem;
    padding: 0.45rem 0.75rem;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 150ms ease;
  }

  .connect-display-button:hover {
    background: #2563eb;
  }

  .settings-button {
    background: #374151;
    color: #f3f4f6;
    border: 1px solid #4b5563;
    border-radius: 0.5rem;
    padding: 0.45rem 0.75rem;
    font: inherit;
    cursor: pointer;
  }
</style>
