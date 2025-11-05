// frontend/debug/errorTap.ts
// 1) Pause on any TypeError like "Cannot read properties of undefined (reading 'applied')" or "reading 'root'"
if (typeof window !== 'undefined') {
  window.addEventListener("error", (e) => {
    const msg = (e?.error?.message || e?.message || "").toString();
    if (/reading 'applied'|facets\.applied|reading 'root'|facets\.root/i.test(msg)) {
      // Show a readable stack and pause
      // Tip: In Chrome DevTools, enable "Pause on exceptions" for an automatic breakpoint.
      // We also force a debugger break here.
      // eslint-disable-next-line no-debugger
      debugger;
      console.group("%cTypeError reading 'applied' or 'root'", "color:#b91c1c;font-weight:600");
      console.error(e.error || e);
      console.groupEnd();
    }
  });

  // 2) Also catch promise rejections (often where fetch/JSON handling lives)
  window.addEventListener("unhandledrejection", (e) => {
    const msg = (e?.reason?.message || "").toString();
    if (/reading 'applied'|facets\.applied|reading 'root'|facets\.root/i.test(msg)) {
      // eslint-disable-next-line no-debugger
      debugger;
      console.group("%cUnhandledRejection on 'applied' or 'root'", "color:#b91c1c;font-weight:600");
      console.error(e.reason);
      console.groupEnd();
    }
  });
}
