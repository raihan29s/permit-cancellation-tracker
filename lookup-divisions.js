/**
 * lookup-divisions.js
 * Fetches all Grand Canyon divisions and lets you search by name or code.
 *
 * Usage:
 *   node lookup-divisions.js              → prints all divisions
 *   node lookup-divisions.js cbg          → filters by keyword "cbg"
 *   node lookup-divisions.js cottonwood   → filters by keyword "cottonwood"
 */

const https = require("https");

const PERMIT_ID = "4675337";
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
  Accept: "application/json",
  Referer: `https://www.recreation.gov/permits/${PERMIT_ID}`,
};

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: HEADERS }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve(JSON.parse(body)));
    }).on("error", reject);
  });
}

async function main() {
  const keyword = (process.argv[2] ?? "").toLowerCase();

  console.log("Fetching Grand Canyon permit divisions...\n");
  const data = await get(`https://www.recreation.gov/api/permitcontent/${PERMIT_ID}`);
  const raw = data?.payload?.divisions;

  // Divisions can come back as an array OR as an object keyed by division_id
  let divisions = [];
  if (Array.isArray(raw)) {
    divisions = raw;
  } else if (raw && typeof raw === "object") {
    divisions = Object.values(raw);
  } else {
    console.log("Could not find divisions. Top-level payload keys:", Object.keys(data?.payload ?? {}));
    console.log("\nRaw divisions value:", JSON.stringify(raw).slice(0, 300));
    process.exit(1);
  }

  const filtered = keyword
    ? divisions.filter((d) => (d.name ?? "").toLowerCase().includes(keyword))
    : divisions;

  console.log(`${keyword ? `Matching "${keyword}"` : "All divisions"} (${filtered.length} of ${divisions.length}):\n`);
  console.log("Division ID".padEnd(16) + "Name");
  console.log("-".repeat(80));

  filtered.forEach((d) => {
    const id = (d.division_id ?? d.id ?? "?").toString().padEnd(16);
    console.log(`${id}${d.name ?? "?"}`);
  });

  if (filtered.length === 0) {
    console.log("\nNo matches. Try a different keyword.");
    console.log("Examples:  node lookup-divisions.js bright");
    console.log("           node lookup-divisions.js cottonwood");
    console.log("           node lookup-divisions.js cbg");
  }
}

main().catch(console.error);
