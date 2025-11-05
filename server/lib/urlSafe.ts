export function tryURL(raw?: string): URL | null {
  try {
    if (!raw || typeof raw !== "string") return null;
    let s = raw.trim();
    if (!s) return null;
    // Only add https:// if it doesn't have any protocol at all
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s)) s = "https://" + s;
    return new URL(s);
  } catch {
    return null;
  }
}
