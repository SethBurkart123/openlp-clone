/**
 * Computes a shareable control-panel display entry URL.
 *
 * The preferred entrypoint is the proxied `/display` route on the control
 * panel itself so the display shell still loads even when the upstream server
 * has not started yet. When the browser is on `localhost`, a dev-time LAN host
 * can be injected by Vite so copy/QR sharing stays reachable from other
 * devices on the same network.
 */

declare const __WORSHIP_PRESENTER_DEV_LAN_HOST__: string | undefined;

const DISPLAY_ENTRY_PORT = 4101;

const isLoopbackHostname = (hostname: string): boolean => {
  const normalized = hostname.trim().toLowerCase();

  return (
    normalized === "localhost" ||
    normalized === "0.0.0.0" ||
    normalized === "::1" ||
    normalized === "[::1]" ||
    normalized.startsWith("127.")
  );
};

const normalizeShareHost = (value: string | null | undefined): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed || isLoopbackHostname(trimmed)) {
    return null;
  }

  return trimmed;
};

export interface DisplayUrlOptions {
  /** Override `window.location` for testing. */
  location?: Pick<Location, "hostname" | "protocol" | "port">;
  /** Override the preferred LAN/share host. Pass `null` to disable the dev fallback. */
  shareHost?: string | null;
}

const getConfiguredShareHost = (options: DisplayUrlOptions): string | null => {
  if (Object.hasOwn(options, "shareHost")) {
    return normalizeShareHost(options.shareHost);
  }

  return normalizeShareHost(
    typeof __WORSHIP_PRESENTER_DEV_LAN_HOST__ === "string" ? __WORSHIP_PRESENTER_DEV_LAN_HOST__ : null
  );
};

const resolveDisplayHostname = (options: DisplayUrlOptions): string => {
  const loc = options.location ?? (typeof globalThis.location !== "undefined" ? globalThis.location : undefined);
  const hostname = loc?.hostname?.trim() || "";

  if (hostname && !isLoopbackHostname(hostname)) {
    return hostname;
  }

  return (getConfiguredShareHost(options) ?? hostname) || "localhost";
};

/**
 * Returns the shareable display page URL, e.g.
 * `http://192.168.1.42:4101/display`.
 */
export const getDisplayUrl = (options: DisplayUrlOptions = {}): string => {
  const loc =
    options.location ?? (typeof globalThis.location !== "undefined" ? globalThis.location : undefined);

  const protocol = loc?.protocol || "http:";
  const hostname = resolveDisplayHostname(options);

  return `${protocol}//${hostname}:${DISPLAY_ENTRY_PORT}/display`;
};

/**
 * Copies text to the clipboard.  Falls back to `document.execCommand` when
 * the Clipboard API is unavailable (non-HTTPS contexts).
 *
 * Returns `true` on success, `false` on failure.
 */
export const copyToClipboard = async (text: string): Promise<boolean> => {
  // Prefer the async Clipboard API when available.
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to the legacy fallback.
    }
  }

  // Legacy fallback for HTTP contexts.
  if (typeof document !== "undefined") {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }

  return false;
};
