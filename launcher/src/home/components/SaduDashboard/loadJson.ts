const REQUEST_TIMEOUT_MS = 10 * 1000;

/** Any JSON over the network, with a time limit. */
export const loadJson = async <T>(url: string, fresh = false): Promise<T> => {
  // A connection that hangs must not keep the cards waiting for good.
  // eslint-disable-next-line compat/compat -- older engines go without the timeout
  const abort = typeof AbortController === "function" ? new AbortController() : undefined;
  const timer = window.setTimeout(() => abort?.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { cache: fresh ? "no-store" : "default", signal: abort?.signal });
    if (!response.ok) {
      throw new Error(String(response.status));
    }
    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
};
