const db = require("../db");

const BASE_URL = "https://api-v3.mbta.com";
const ROUTES = ["Red", "Mattapan", "Orange", "Blue", "Green-B", "Green-C", "Green-D", "Green-E"];

// Trains stop at a platform for roughly 20-60 seconds, so vehicles are checked
// often enough to catch nearly every stop. 5 requests a minute in total stays
// well under the MBTA API's limit for requests without a key.
const VEHICLE_POLL_MS = 15 * 1000;
const PREDICTION_POLL_MS = 60 * 1000;

// Delays outside this range almost always come from a prediction being matched to
// the wrong schedule (e.g. a different service day), not from a real delay.
const MIN_DELAY_SECONDS = -15 * 60;
const MAX_DELAY_SECONDS = 60 * 60;

// ---------------------------------------------------------------------------
// Arrivals (actual train arrivals, used for wait times)
// ---------------------------------------------------------------------------

// The first poll that sees a train stopped at a platform wins; later polls of the
// same stop are ignored, so arrived_at stays the earliest time it was seen there.
const insertArrival = db.prepare(`
  INSERT OR IGNORE INTO arrivals
    (route_id, stop_id, stop_name, direction_id, trip_id, vehicle_id, service_date, arrived_at)
  VALUES (@route_id, @stop_id, @stop_name, @direction_id, @trip_id, @vehicle_id, @service_date, @arrived_at)
`);
const logPoll = db.prepare("INSERT OR IGNORE INTO poll_log (polled_at) VALUES (?)");

async function pollVehicles() {
  try {
    const response = await fetch(
      `${BASE_URL}/vehicles?filter[route]=${ROUTES.join(",")}&include=stop`
    );
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    const json = await response.json();

    const stopById = Object.fromEntries(
      (json.included ?? []).filter((r) => r.type === "stop").map((s) => [s.id, s])
    );

    let recorded = 0;
    for (const vehicle of json.data) {
      const a = vehicle.attributes;
      if (a.current_status !== "STOPPED_AT" || !a.updated_at) continue;

      const stopId = vehicle.relationships.stop?.data?.id;
      const tripId = vehicle.relationships.trip?.data?.id;
      const routeId = vehicle.relationships.route?.data?.id;
      if (!stopId || !tripId || !routeId) continue;
      // Non-revenue trains (moving to or from a yard) don't carry passengers.
      if (tripId.startsWith("NONREV-") || a.revenue === "NON_REVENUE") continue;

      // Extra (ADDED-) trips are kept here: an extra train shortens the wait for riders.
      const result = insertArrival.run({
        route_id: routeId,
        stop_id: stopId,
        stop_name: stopById[stopId]?.attributes?.name ?? null,
        direction_id: a.direction_id,
        trip_id: tripId,
        vehicle_id: vehicle.id,
        service_date: a.updated_at.slice(0, 10),
        arrived_at: a.updated_at,
      });
      recorded += result.changes;
    }

    logPoll.run(new Date().toISOString());
    if (recorded > 0) console.log(`Vehicles: ${recorded} new arrivals`);
  } catch (error) {
    console.error("Vehicle poll failed:", error.message);
  }
}

// ---------------------------------------------------------------------------
// Predictions vs schedule (used for planned gaps between trains and delay export)
// ---------------------------------------------------------------------------

// trip_id alone is not unique: MBTA reuses the same trip IDs every service day.
// scheduled_time is part of the key so each day's run of a trip gets its own row.
const upsertDelay = db.prepare(`
  INSERT INTO delay_observations
    (route_id, stop_id, stop_name, trip_id, direction_id, time_type,
     scheduled_time, predicted_time, delay_seconds, observed_at)
  VALUES (@route_id, @stop_id, @stop_name, @trip_id, @direction_id, @time_type,
          @scheduled_time, @predicted_time, @delay_seconds, @observed_at)
  ON CONFLICT(trip_id, stop_id, scheduled_time) DO UPDATE SET
    predicted_time = excluded.predicted_time,
    delay_seconds = excluded.delay_seconds,
    observed_at = excluded.observed_at
`);

// Compare like with like: predicted arrival vs scheduled arrival, or predicted
// departure vs scheduled departure. Never mix the two (terminus stops only have
// one of them, which used to produce bogus 60+ minute "delays").
function matchTimes(prediction, schedule) {
  const p = prediction.attributes;
  const s = schedule.attributes;
  if (p.arrival_time && s.arrival_time) {
    return { timeType: "arrival", predicted: p.arrival_time, scheduled: s.arrival_time };
  }
  if (p.departure_time && s.departure_time) {
    return { timeType: "departure", predicted: p.departure_time, scheduled: s.departure_time };
  }
  return null;
}

async function pollPredictions() {
  try {
    const response = await fetch(
      `${BASE_URL}/predictions?filter[route]=${ROUTES.join(",")}&include=schedule,stop`
    );
    if (!response.ok) throw new Error(`Request failed: ${response.status}`);
    const json = await response.json();

    const scheduleById = Object.fromEntries(
      (json.included ?? []).filter((r) => r.type === "schedule").map((s) => [s.id, s])
    );
    const stopById = Object.fromEntries(
      (json.included ?? []).filter((r) => r.type === "stop").map((s) => [s.id, s])
    );

    let saved = 0;
    let rejected = 0;

    for (const prediction of json.data) {
      const tripId = prediction.relationships.trip?.data?.id;
      if (!tripId || tripId.startsWith("ADDED-")) continue; // extra trips have no base schedule

      const schedule = scheduleById[prediction.relationships.schedule?.data?.id];
      if (!schedule) continue; // no schedule to compare against

      const times = matchTimes(prediction, schedule);
      if (!times) continue;

      const delaySeconds = Math.round(
        (new Date(times.predicted) - new Date(times.scheduled)) / 1000
      );
      if (delaySeconds < MIN_DELAY_SECONDS || delaySeconds > MAX_DELAY_SECONDS) {
        rejected++;
        continue;
      }

      const stopId = prediction.relationships.stop?.data?.id;
      upsertDelay.run({
        route_id: prediction.relationships.route.data.id,
        stop_id: stopId,
        stop_name: stopById[stopId]?.attributes?.name ?? null,
        trip_id: tripId,
        direction_id: prediction.attributes.direction_id,
        time_type: times.timeType,
        scheduled_time: times.scheduled,
        predicted_time: times.predicted,
        delay_seconds: delaySeconds,
        observed_at: new Date().toISOString(),
      });
      saved++;
    }

    console.log(`Predictions: ${saved} saved, ${rejected} rejected as implausible`);
  } catch (error) {
    console.error("Prediction poll failed:", error.message);
  }
}

pollVehicles();
pollPredictions();
setInterval(pollVehicles, VEHICLE_POLL_MS);
setInterval(pollPredictions, PREDICTION_POLL_MS);
