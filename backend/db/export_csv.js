// Exports delay observations to CSV for Power BI or Excel.
//
//   node db/export_csv.js            -> writes db/delay_observations.csv
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const db = new Database(path.join(__dirname, "mbta.db"), { readonly: true });

// Times are stored with Boston's local UTC offset, so characters 1-10 are the local
// date and 12-13 the local hour.
const rows = db.prepare(`
  SELECT
    route_id,
    CASE WHEN route_id LIKE 'Green-%' THEN 'Green' ELSE route_id END AS line,
    stop_id,
    stop_name,
    direction_id,
    trip_id,
    time_type,
    scheduled_time,
    predicted_time,
    substr(scheduled_time, 1, 10) AS service_date,
    CAST(substr(scheduled_time, 12, 2) AS INTEGER) AS scheduled_hour,
    delay_seconds,
    ROUND(delay_seconds / 60.0, 2) AS delay_minutes
  FROM delay_observations
  ORDER BY scheduled_time
`).all();

const columns = Object.keys(rows[0] ?? {});
const escape = (value) => {
  if (value == null) return "";
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const csv = [columns.join(","), ...rows.map((r) => columns.map((c) => escape(r[c])).join(","))].join("\n");
const outPath = path.join(__dirname, "delay_observations.csv");
fs.writeFileSync(outPath, csv + "\n");
console.log(`Wrote ${rows.length} rows to ${outPath}`);
