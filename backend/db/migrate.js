// One-time migration: rebuilds delay_observations with the corrected schema and
// cleans the rows collected before the delay fix.
//
//   node db/migrate.js
//
// What it does to existing rows:
// - Rebuilds scheduled_time from predicted_time - delay_seconds. The old upsert
//   updated delay_seconds each day but never scheduled_time, so the stored
//   scheduled_time was often from an earlier day.
// - Drops rows whose delay is outside -15 min .. +60 min (wrong-day schedule matches).
// - Marks time_type as 'unknown' because the old poller did not record it.
const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(path.join(__dirname, "mbta.db"));

const MIN_DELAY_SECONDS = -15 * 60;
const MAX_DELAY_SECONDS = 60 * 60;

// Subtract seconds from an ISO timestamp while keeping its original UTC offset,
// so the rebuilt scheduled times look like the ones MBTA returns.
function shiftKeepingOffset(iso, seconds) {
  const match = iso.match(/([+-])(\d{2}):(\d{2})$/);
  const offsetMinutes = match
    ? (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3]))
    : 0;
  const local = new Date(new Date(iso).getTime() - seconds * 1000 + offsetMinutes * 60000);
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(offsetMinutes);
  const offset = `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
  return local.toISOString().slice(0, 19) + offset;
}

const hasTimeType = db
  .prepare("SELECT 1 FROM pragma_table_info('delay_observations') WHERE name = 'time_type'")
  .get();
if (hasTimeType) {
  console.log("Already migrated, nothing to do.");
  process.exit(0);
}

const oldRows = db.prepare("SELECT * FROM delay_observations").all();

const migrate = db.transaction(() => {
  db.exec("ALTER TABLE delay_observations RENAME TO delay_observations_old");
  db.exec(require("fs").readFileSync(path.join(__dirname, "schema.sql"), "utf-8"));

  const insert = db.prepare(`
    INSERT OR IGNORE INTO delay_observations
      (route_id, stop_id, stop_name, trip_id, direction_id, time_type,
       scheduled_time, predicted_time, delay_seconds, observed_at)
    VALUES (@route_id, @stop_id, @stop_name, @trip_id, @direction_id, 'unknown',
            @scheduled_time, @predicted_time, @delay_seconds, @observed_at)
  `);

  let kept = 0;
  let dropped = 0;
  for (const row of oldRows) {
    if (
      row.delay_seconds == null ||
      !row.predicted_time ||
      row.delay_seconds < MIN_DELAY_SECONDS ||
      row.delay_seconds > MAX_DELAY_SECONDS
    ) {
      dropped++;
      continue;
    }
    insert.run({ ...row, scheduled_time: shiftKeepingOffset(row.predicted_time, row.delay_seconds) });
    kept++;
  }

  db.exec("DROP TABLE delay_observations_old");
  return { kept, dropped };
});

const { kept, dropped } = migrate();
console.log(`Migrated ${oldRows.length} rows: kept ${kept}, dropped ${dropped} implausible`);
