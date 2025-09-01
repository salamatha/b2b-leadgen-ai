import { searchPeople } from "../src/linkedin/peopleSearch.js";

(async () => {
  try {
    const rows = await searchPeople("IT Manager Saudi Arabia");
    console.log(rows.slice(0, 5));
  } catch (e: any) {
    console.error("Smoke failed:", e?.message || e);
    process.exit(1);
  }
})();
