const fetch = require("node-fetch");

const BASE_URL = "https://www.recreation.gov/api";
const PERMIT_ID = "4675337";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = () => sleep(300 + Math.random() * 700);

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
  Referer: `https://www.recreation.gov/permits/${PERMIT_ID}/registration/detailed-availability`,
  Origin: "https://www.recreation.gov",
};

/**
 * Fetch availability for one division for one month.
 * Endpoint discovered from HAR file analysis.
 *
 * @param {string} divisionId  e.g. "4675337032"
 * @param {number} month       1–12
 * @param {number} year        e.g. 2026
 * @returns {Object}  { bools: {"2026-09-01": true/false, ...},
 *                      quota_type_maps: { ConstantQuotaUsageDaily: { "2026-09-01": { remaining, total, ... } } } }
 */
async function fetchDivisionMonth(divisionId, month, year) {
  await jitter();

  const url = `${BASE_URL}/permititinerary/${PERMIT_ID}/division/${divisionId}/availability/month?month=${month}&year=${year}`;
  const res = await fetch(url, { headers: HEADERS });

  if (res.status === 429) {
    console.warn(" Rate limited — waiting 30s");
    await sleep(30_000);
    return fetchDivisionMonth(divisionId, month, year);
  }

  if (!res.ok) throw new Error(`API ${res.status} for division ${divisionId} ${month}/${year}`);

  const data = await res.json();
  return data?.payload ?? {};
}

/**
 * Fetch all watched divisions across all watched months.
 * Returns a flat snapshot: { divisionId: { "YYYY-MM-DD": remaining } }
 *
 * @param {string[]} divisionIds
 * @param {Array<{month,year}>} monthsToWatch
 */
async function fetchAllAvailability(divisionIds, monthsToWatch) {
  const snapshot = {};

  for (const divId of divisionIds) {
    snapshot[divId] = {};
    for (const { month, year } of monthsToWatch) {
      try {
        const payload = await fetchDivisionMonth(divId, month, year);

        // "bools" tells us simply true/false per date
        // quota_type_maps.ConstantQuotaUsageDaily gives us remaining count
        const bools = payload.bools ?? {};
        const quotaMap = payload.quota_type_maps?.ConstantQuotaUsageDaily ?? {};

        for (const [date, isAvailable] of Object.entries(bools)) {
          const dateKey = date.slice(0, 10);
          if (isAvailable) {
            // Try to get the exact remaining count, fall back to 1
            const remaining = quotaMap[dateKey]?.remaining ?? 1;
            snapshot[divId][dateKey] = remaining;
          } else {
            snapshot[divId][dateKey] = 0;
          }
        }
      } catch (err) {
        console.warn(`Skipping division ${divId} ${month}/${year}: ${err.message}`);
      }
    }
  }

  return snapshot;
}

module.exports = { fetchDivisionMonth, fetchAllAvailability };
