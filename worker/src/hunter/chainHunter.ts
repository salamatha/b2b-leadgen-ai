// worker/src/hunter/chainHunter.ts
import type { Vertical } from "../scrapers/linkedin.ts";
import { previewSearch } from "../scrapers/linkedin.ts";

export type HuntArgs = {
  userId: string;
  query: string;                                // LinkedIn keywords or a search URL
  vertical?: Exclude<Vertical, "jobs" | "posts">; // "companies" | "people"
  debug?: boolean;
};

/**
 * Runs a lightweight preview of a LinkedIn search (companies/people)
 * and returns page metadata (URL, title, count hint).
 */
export async function huntCompaniesPeopleProfiles({
  userId,
  query,
  vertical = "companies",
}: HuntArgs) {
  const result = await previewSearch(userId, query, vertical);
  return result; // { ok, vertical, finalUrl, title, countHint }
}
