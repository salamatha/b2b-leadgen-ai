// frontend/debug/netTap.ts
const interesting = [
  "/api/chat/plan-url",
  "/api/linkedin-sessions",
  "/api/linkedin-sessions/status",
  "/api/hunts/preview",
];

const originalFetch = window.fetch;
(window as any).fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : (input as any)?.url || "";
  const res = await originalFetch(input, init);
  try {
    if (interesting.some(p => url.includes(p))) {
      const cloned = res.clone();
      let body: any = null;
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        body = await cloned.json();
      } else {
        const txt = await cloned.text();
        try { body = JSON.parse(txt); } catch { body = { __text__: txt.slice(0, 400) }; }
      }

      console.groupCollapsed(
        "%cNET %s %s  → %s",
        "color:#0369a1",
        (init?.method || (input as any)?.method || "GET"),
        url,
        res.status
      );
      console.log("headers:", Object.fromEntries(res.headers.entries()));
      console.log("shape:", body ? Object.keys(body) : "(empty)");
      console.log("preview:", body);
      // 🔎 show the exact path your UI is probably using:
      console.log("facets?.applied:", body?.facets?.applied);
      console.log("filters?.applied:", body?.filters?.applied);
      console.log("data?.facets?.applied:", body?.data?.facets?.applied);
      console.log("response?.facets?.applied:", body?.response?.facets?.applied);
      console.groupEnd();
    }
  } catch (e) {
    console.warn("netTap log failed:", e);
  }
  return res;
};
