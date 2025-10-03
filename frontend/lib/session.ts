export function getSessionId(): string {
  const key = "sb_session";
  let id = typeof window !== "undefined" ? localStorage.getItem(key) : null;
  if (!id) {
    const gen = (typeof crypto !== "undefined" && "randomUUID" in crypto)
      ? (crypto as any).randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
    if (typeof window !== "undefined") localStorage.setItem(key, gen);
    id = gen;
  }
  return id as string;
}


