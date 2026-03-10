/**
 * Computes a shareable display URL based on the current hostname.
 *
 * Uses `window.location.hostname` so the URL is LAN-accessible — other
 * devices on the same network can open it directly.  Falls back to
 * "localhost" when `window.location` is unavailable (SSR / tests).
 *
 * The display is always served by the server on port 4100.
 */

const SERVER_PORT = 4100;

export interface DisplayUrlOptions {
  /** Override `window.location` for testing. */
  location?: Pick<Location, "hostname" | "protocol">;
}

/**
 * Returns the shareable display page URL, e.g.
 * `http://192.168.1.42:4100/display`.
 */
export const getDisplayUrl = (options: DisplayUrlOptions = {}): string => {
  const loc =
    options.location ?? (typeof globalThis.location !== "undefined" ? globalThis.location : undefined);

  const hostname = loc?.hostname || "localhost";
  const protocol = loc?.protocol || "http:";

  return `${protocol}//${hostname}:${SERVER_PORT}/display`;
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
