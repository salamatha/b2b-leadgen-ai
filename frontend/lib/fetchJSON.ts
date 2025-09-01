// frontend/lib/fetchJSON.ts
/**
 * Safe JSON fetch helper.
 * - Forces JSON headers
 * - Refuses to parse non-JSON (e.g., HTML error pages)
 * - Surfaces server {ok:false,error,code} nicely
 */
export async function fetchJSON<T = any>(
  url: string,
  opts: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...opts,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    },
  });

  const contentType = res.headers.get("content-type") || "";
  const text = await res.text();

  // Parse only if server says JSON
  let data: any = null;
  if (contentType.includes("application/json")) {
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(`Bad JSON from server (HTTP ${res.status}).`);
    }
  } else {
    // Show a helpful snippet of the non-JSON body (often an HTML error page)
    const snippet = text.slice(0, 400).replace(/\s+/g, " ").trim();
    throw new Error(
      `Server returned ${contentType || "non-JSON"} (HTTP ${res.status}). ${snippet}`
    );
  }

  if (!res.ok || data?.ok === false) {
    const msg = data?.error || data?.message || `HTTP ${res.status}`;
    const code = data?.code ? ` [${data.code}]` : "";
    throw new Error(`${msg}${code}`);
  }

  return data as T;
}
