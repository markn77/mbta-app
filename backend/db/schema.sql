-- Predicted vs scheduled times. Used for the planned gap between trains,
-- and kept for delay analysis / CSV export.
CREATE TABLE IF NOT EXISTS delay_observations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    route_id TEXT NOT NULL,
    stop_id TEXT NOT NULL,
    stop_name TEXT,
    trip_id TEXT NOT NULL,
    direction_id INTEGER,
    time_type TEXT,            -- 'arrival' or 'departure' (which pair of times was compared)
    scheduled_time TEXT NOT NULL,
    predicted_time TEXT,
    delay_seconds INTEGER,
    observed_at TEXT NOT NULL,
    -- MBTA reuses trip IDs every day, so the scheduled time is part of the key
    UNIQUE(trip_id, stop_id, scheduled_time)
);

-- Actual arrivals: the first time a train was seen stopped at a platform.
-- The time between consecutive arrivals at a stop is the rider's wait.
CREATE TABLE IF NOT EXISTS arrivals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    route_id TEXT NOT NULL,
    stop_id TEXT NOT NULL,
    stop_name TEXT,
    direction_id INTEGER,
    trip_id TEXT NOT NULL,
    vehicle_id TEXT,
    service_date TEXT NOT NULL,   -- local date (YYYY-MM-DD) of the arrival
    arrived_at TEXT NOT NULL,     -- local time with UTC offset, from the vehicle feed
    UNIQUE(trip_id, stop_id, service_date)
);

-- One row per successful vehicle poll. Gaps in this log mean the poller was
-- off, so time between trains during those gaps is not counted as a wait.
CREATE TABLE IF NOT EXISTS poll_log (
    polled_at TEXT PRIMARY KEY
);

CREATE INDEX IF NOT EXISTS idx_arrivals_stop ON arrivals(route_id, stop_id, arrived_at);
CREATE INDEX IF NOT EXISTS idx_delay_stop ON delay_observations(route_id, stop_id, scheduled_time);
