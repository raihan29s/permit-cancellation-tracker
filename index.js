require("dotenv").config();

const { fetchAllAvailability } = require("./src/api");
const { loadState, saveState, detectOpenings, DIVISIONS, isDateInRange } = require("./src/checker");
const { sendAlerts, sendStartupMessage } = require("./src/notify");

// ── HOW TO FIND DIVISION IDs ──────────────────────────────────────────────────
// Run: node lookup-divisions.js <keyword>
// e.g: node lookup-divisions.js cbg        → finds CBG - Bright Angel divisions
//      node lookup-divisions.js cottonwood → finds Cottonwood divisions
//      node lookup-divisions.js            → lists all 179 divisions
// ─────────────────────────────────────────────────────────────────────────────

const CONFIG = {
  // Division IDs to watch. Verify with: node lookup-divisions.js cbg
  divisionIds: [
    "4675337032", // Bright Angel Campground / CBG (Small Group, 1-6 people)
    // "4675337033", // Bright Angel Campground / CBG (Large Group, 7-11 people)
    "4675337039", // Cottonwood Campground / CCG (Small Group, 1-6 people)
    // "4675337041", // Cottonwood Campground / CCG (Large Group, 7-11 people)
  ],

  // Only May 2026 since target date is 05/23/26
  monthsToWatch: [
    { month: 5, year: 2026 },
  ],

  // Locked to your specific target date — change or set null for any date
  dateRange: {
    start: "2026-05-28",
    end:   "2026-05-28",
  },

  pollIntervalMinutes: 3,
};

const runOnce = process.argv.includes("--once");

async function poll(state, isFirstRun = false) {
  const timestamp = new Date().toLocaleTimeString();
  const totalRequests = CONFIG.divisionIds.length * CONFIG.monthsToWatch.length;
  process.stdout.write(`[${timestamp}] Checking ${totalRequests} request(s)... `);

  try {
    const newSnapshot = await fetchAllAvailability(CONFIG.divisionIds, CONFIG.monthsToWatch);

    // Count how many slots match our date filter
    const targetDate = CONFIG.dateRange.start;
    const hits = CONFIG.divisionIds
      .map(id => ({ id, remaining: newSnapshot[id]?.[targetDate] ?? 0 }))
      .filter(x => x.remaining > 0);

    if (hits.length > 0) {
      const summary = hits.map(x => `${DIVISIONS[x.id] ?? x.id}: ${x.remaining} spot(s)`).join(", ");
      console.log(`${targetDate} → ${summary}`);
    } else {
      console.log(`${targetDate} → fully booked`);
    }

    if (isFirstRun) {
      console.log("   First run — baseline saved. Will alert on new openings from next check.\n");
      state.snapshot = newSnapshot;
      state.lastUpdated = new Date().toISOString();
      saveState(state);
      return;
    }

    const openings = detectOpenings(newSnapshot, state.snapshot, CONFIG);
    
    if (openings.length > 0) {
      console.log(`\n ${openings.length} new opening(s)!`);
      await sendAlerts(openings);
    }

    state.snapshot = newSnapshot;
    state.lastUpdated = new Date().toISOString();
    saveState(state);
  } catch (err) {
    console.error(`\n[${timestamp}] Poll error:`, err.message);
  }
}

async function main() {
  const [start, end] = [CONFIG.dateRange.start, CONFIG.dateRange.end];
  const dateLabel = start === end ? start : `${start} → ${end}`;

  console.log(" Grand Canyon Permit Alert — " + dateLabel);
  console.log("=".repeat(48));
  CONFIG.divisionIds.forEach(id => console.log(`  • ${DIVISIONS[id] ?? id}`));
  console.log("=".repeat(48) + "\n");

  await sendStartupMessage();

  const state = loadState();
  const isFirstRun = !state.lastUpdated;

  if (isFirstRun) {
    console.log(" First run — building baseline...\n");
  } else {
    console.log(` Resuming. Last check: ${state.lastUpdated}\n`);
  }

  // If requested, send alerts for any currently-available dates (ignore previous state)
  if (process.argv.includes("--alert-current")) {
    try {
      const currentSnapshot = await fetchAllAvailability(CONFIG.divisionIds, CONFIG.monthsToWatch);
      const openings = [];
      for (const [divId, dateMap] of Object.entries(currentSnapshot)) {
        for (const [date, remaining] of Object.entries(dateMap)) {
          if (remaining > 0 && isDateInRange(date, CONFIG.dateRange)) {
            openings.push({
              divisionId: divId,
              divisionName: DIVISIONS[divId] ?? divId,
              date,
              spotsAvailable: remaining,
            });
          }
        }
      }

      if (openings.length > 0) {
        console.log(`\nFound ${openings.length} currently-available opening(s). Sending alerts...`);
        await sendAlerts(openings);
      } else {
        console.log("\nNo currently-available dates found.");
      }
    } catch (err) {
      console.error("Error fetching current availability:", err.message);
    }

    process.exit(0);
  }

  await poll(state, isFirstRun);

  if (runOnce) {
    console.log(" --once flag set, exiting.");
    process.exit(0);
  }

  const intervalMs = CONFIG.pollIntervalMinutes * 60 * 1000;
  console.log(` Polling every ${CONFIG.pollIntervalMinutes} min. Ctrl+C to stop.\n`);
  setInterval(() => poll(state, false), intervalMs);
}

main().catch(err => { console.error("Fatal:", err); process.exit(1); });
