const fs = require("fs");
const path = require("path");

const STATE_FILE = path.join(__dirname, "../state.json");

// ─── Division ID → human-readable name ───────────────────────────────────────
// Discovered from HAR file: these are the 6 corridor campground divisions
// loaded when browsing "Classic GC Hike" on recreation.gov/permits/4675337
const DIVISIONS = {
  // ── Corridor campgrounds (most popular, first-come-first-served after lottery) ──
  "4675337032": "Bright Angel Campground (Small Group)",
  "4675337033": "Bright Angel Campground (Large Group)",
  "4675337034": "Havasupai Gardens Campground (Small Group)",
  "4675337036": "Havasupai Gardens Campground (Large Group)",
  "4675337039": "Cottonwood Campground (Small Group)",
  "4675337041": "Cottonwood Campground (Large Group)",
};

function getDivisionName(divId) {
  return DIVISIONS[divId] ?? `Division ${divId}`;
}

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    }
  } catch (e) {
    console.warn("Could not read state file, starting fresh:", e.message);
  }
  return { snapshot: {}, lastUpdated: null };
}

function saveState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

/**
 * Compare new snapshot to previous. Returns openings:
 * { divisionId, divisionName, date, spotsAvailable }
 *
 * Only fires when a date transitions from 0 → >0 (actual cancellation/release).
 *
 * @param {Object} newSnapshot  { divId: { "YYYY-MM-DD": remaining } }
 * @param {Object} prevSnapshot same shape
 * @param {Object} filters      { dateRange: {start, end} }
 */
function detectOpenings(newSnapshot, prevSnapshot, filters) {
  const openings = [];

  for (const [divId, dateMap] of Object.entries(newSnapshot)) {
    const prevDates = prevSnapshot[divId] ?? {};

    for (const [date, remaining] of Object.entries(dateMap)) {
      const wasAvailable = (prevDates[date] ?? 0) > 0;
      const isAvailable = remaining > 0;

      if (isAvailable && !wasAvailable) {
        if (isDateInRange(date, filters.dateRange)) {
          openings.push({
            divisionId: divId,
            divisionName: getDivisionName(divId),
            date,
            spotsAvailable: remaining,
          });
        }
      }
    }
  }

  return openings;
}

function isDateInRange(dateStr, dateRange) {
  if (!dateRange || (!dateRange.start && !dateRange.end)) return true;
  const d = new Date(dateStr + "T12:00:00Z");
  if (dateRange.start && d < new Date(dateRange.start + "T00:00:00Z")) return false;
  if (dateRange.end && d > new Date(dateRange.end + "T23:59:59.999Z")) return false;
  return true;
}

module.exports = { loadState, saveState, detectOpenings, getDivisionName, DIVISIONS, isDateInRange };
