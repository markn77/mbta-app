// Wait-time calculations: how long riders wait between trains at a stop.
//
// A "gap" is the time between two consecutive train arrivals at the same stop
// (same route and platform). A gap only counts if the poller was running the
// whole time; otherwise a missing train would look like a long wait.

const MAX_POLL_GAP_SECONDS = 120;   // poller considered "off" if polls are further apart
const MAX_TRAIN_GAP_SECONDS = 45 * 60; // longer gaps are service breaks, not waits
const LONG_WAIT_FACTOR = 1.5;        // a gap 1.5x the planned gap counts as a long wait

const toMs = (iso) => new Date(iso).getTime();
const hourOf = (iso) => Number(iso.slice(11, 13)); // local hour from "YYYY-MM-DDTHH:..-04:00"

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function percentile(values, p) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

// Periods when the poller was not running, as [start, end] pairs in milliseconds.
function loadDowntime(db) {
  const polls = db.prepare("SELECT polled_at FROM poll_log ORDER BY polled_at").all();
  const downtime = [];
  for (let i = 1; i < polls.length; i++) {
    const prev = toMs(polls[i - 1].polled_at);
    const cur = toMs(polls[i].polled_at);
    if (cur - prev > MAX_POLL_GAP_SECONDS * 1000) downtime.push([prev, cur]);
  }
  const first = polls.length ? toMs(polls[0].polled_at) : null;
  const last = polls.length ? toMs(polls[polls.length - 1].polled_at) : null;
  return { downtime, first, last };
}

function coveredByPoller(startMs, endMs, poller) {
  if (poller.first == null || startMs < poller.first || endMs > poller.last) return false;
  return !poller.downtime.some(([down, up]) => down < endMs && up > startMs);
}

// Gaps between consecutive times in a sorted list, keeping only trustworthy ones.
function gapsFrom(times, poller) {
  const gaps = [];
  for (let i = 1; i < times.length; i++) {
    const start = toMs(times[i - 1]);
    const end = toMs(times[i]);
    const seconds = (end - start) / 1000;
    if (seconds <= 0 || seconds > MAX_TRAIN_GAP_SECONDS) continue;
    if (!coveredByPoller(start, end, poller)) continue;
    gaps.push({ hour: hourOf(times[i]), seconds });
  }
  return gaps;
}

function actualGaps(db, routeId, stopId, poller) {
  const times = db
    .prepare("SELECT arrived_at FROM arrivals WHERE route_id = ? AND stop_id = ? ORDER BY arrived_at")
    .all(routeId, stopId)
    .map((r) => r.arrived_at);
  return gapsFrom(times, poller);
}

// Planned gaps come from scheduled times. A schedule is known in advance, so
// poller downtime does not matter, but each service day is handled separately.
function plannedGaps(db, routeId, stopId) {
  const rows = db
    .prepare(
      `SELECT DISTINCT scheduled_time FROM delay_observations
       WHERE route_id = ? AND stop_id = ? ORDER BY scheduled_time`
    )
    .all(routeId, stopId)
    .map((r) => r.scheduled_time);
  const alwaysOn = { first: -Infinity, last: Infinity, downtime: [] };
  return gapsFrom(rows, alwaysOn);
}

function summarize(gaps, plannedSeconds) {
  const seconds = gaps.map((g) => g.seconds);
  const longWaits =
    plannedSeconds == null
      ? null
      : seconds.filter((s) => s > plannedSeconds * LONG_WAIT_FACTOR).length;
  return {
    trains: seconds.length,
    typical_gap_min: seconds.length ? median(seconds) / 60 : null,
    bad_day_gap_min: seconds.length ? percentile(seconds, 90) / 60 : null,
    planned_gap_min: plannedSeconds == null ? null : plannedSeconds / 60,
    long_wait_pct: longWaits == null || !seconds.length ? null : (100 * longWaits) / seconds.length,
  };
}

// Wait times at one stop, overall and by hour of day.
function waitTimesForStop(db, routeId, stopId) {
  const poller = loadDowntime(db);
  const actual = actualGaps(db, routeId, stopId, poller);
  const planned = plannedGaps(db, routeId, stopId);

  const plannedByHour = new Map();
  for (const g of planned) {
    if (!plannedByHour.has(g.hour)) plannedByHour.set(g.hour, []);
    plannedByHour.get(g.hour).push(g.seconds);
  }

  const byHour = [];
  for (let hour = 0; hour < 24; hour++) {
    const gaps = actual.filter((g) => g.hour === hour);
    if (gaps.length === 0) continue;
    const plannedHour = median(plannedByHour.get(hour) ?? []);
    byHour.push({ hour, ...summarize(gaps, plannedHour) });
  }

  // Overall long-wait share: compare each gap to the planned gap for its own hour.
  const overallPlanned = median(planned.map((g) => g.seconds));
  const overall = summarize(actual, overallPlanned);
  const comparable = actual.filter((g) => plannedByHour.has(g.hour));
  overall.long_wait_pct = comparable.length
    ? (100 *
        comparable.filter(
          (g) => g.seconds > median(plannedByHour.get(g.hour)) * LONG_WAIT_FACTOR
        ).length) /
      comparable.length
    : null;

  return { route_id: routeId, stop_id: stopId, overall, by_hour: byHour };
}

// Stops that have arrival data, for the stop picker.
function listStops(db) {
  return db
    .prepare(
      `SELECT route_id, stop_id, MAX(stop_name) AS stop_name, MAX(direction_id) AS direction_id,
              COUNT(*) AS arrivals
       FROM arrivals
       GROUP BY route_id, stop_id
       ORDER BY route_id, stop_name, direction_id`
    )
    .all();
}

// One row per line: typical and bad-day gaps across all its stops.
function lineSummary(db) {
  const poller = loadDowntime(db);
  const routes = db.prepare("SELECT DISTINCT route_id FROM arrivals ORDER BY route_id").all();
  return routes.map(({ route_id }) => {
    const stops = db
      .prepare("SELECT DISTINCT stop_id FROM arrivals WHERE route_id = ?")
      .all(route_id);
    const gaps = stops.flatMap(({ stop_id }) => actualGaps(db, route_id, stop_id, poller));
    const { trains, typical_gap_min, bad_day_gap_min } = summarize(gaps, null);
    return { route_id, trains, typical_gap_min, bad_day_gap_min };
  });
}

function dataCoverage(db) {
  const poller = loadDowntime(db);
  const arrivalCount = db.prepare("SELECT COUNT(*) AS n FROM arrivals").get().n;
  // Time the poller was running = first to last poll, minus the downtime gaps.
  const downtimeMs = poller.downtime.reduce((sum, [down, up]) => sum + (up - down), 0);
  const runningMs = poller.first == null ? 0 : poller.last - poller.first - downtimeMs;
  const hoursCollected = runningMs / 3600000;
  return {
    arrivals: arrivalCount,
    hours_collected: Math.round(hoursCollected * 10) / 10,
    first_poll: poller.first ? new Date(poller.first).toISOString() : null,
    last_poll: poller.last ? new Date(poller.last).toISOString() : null,
  };
}

module.exports = { waitTimesForStop, listStops, lineSummary, dataCoverage };
