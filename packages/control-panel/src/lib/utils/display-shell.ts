export interface DisplayShellResponse {
  status: number;
  body: string;
  contentType: string;
}

export interface ResolveDisplayShellResponseOptions {
  requestMethod?: string;
  requestUrl?: string;
  fallbackHtml: string;
  fetchUpstream: () => Promise<Response>;
}

const DISPLAY_ENTRY_PATHS = new Set(["/display", "/display/"]);
const HTML_CONTENT_TYPE = "text/html; charset=utf-8";

export const isDisplayShellRequest = (requestMethod?: string, requestUrl?: string): boolean => {
  if ((requestMethod ?? "GET").toUpperCase() !== "GET" || !requestUrl) {
    return false;
  }

  const url = new URL(requestUrl, "http://localhost");
  return DISPLAY_ENTRY_PATHS.has(url.pathname);
};

export const resolveDisplayShellResponse = async (
  options: ResolveDisplayShellResponseOptions
): Promise<DisplayShellResponse | null> => {
  if (!isDisplayShellRequest(options.requestMethod, options.requestUrl)) {
    return null;
  }

  try {
    const upstream = await options.fetchUpstream();

    if (upstream.ok) {
      return {
        status: upstream.status,
        body: await upstream.text(),
        contentType: upstream.headers.get("content-type") ?? HTML_CONTENT_TYPE
      };
    }
  } catch {
    // Fall back to the local shell when the upstream server is not reachable.
  }

  return {
    status: 200,
    body: options.fallbackHtml,
    contentType: HTML_CONTENT_TYPE
  };
};
