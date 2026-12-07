import { useMemo, useState } from "react";
import { useStopWaitTimes, useWaitStops, useWaitSummary } from "../../hooks/useWaitTimes";
import { ROUTES, ROUTE_COLORS, DIRECTION_LABELS } from "../../config/routes";
import HourlyWaitChart from "./HourlyWaitChart";
import { hourLabel } from "./hourLabel";
import "./WaitTimeDashboard.css";

const fmtMin = (minutes) => (minutes == null ? "-" : minutes.toFixed(1));

function directionLabel(routeId, directionId) {
  return DIRECTION_LABELS[routeId]?.[directionId] ?? `Direction ${directionId}`;
}

function RouteDot({ routeId }) {
  return <span className="route-dot" style={{ background: ROUTE_COLORS[routeId] ?? "#999" }} />;
}

export default function WaitTimeDashboard() {
  const summary = useWaitSummary();
  const stops = useWaitStops();
  const [routeId, setRouteId] = useState("Red");
  const [stopId, setStopId] = useState(null);

  const stopsForRoute = useMemo(
    () => (stops.data ?? []).filter((s) => s.route_id === routeId),
    [stops.data, routeId]
  );
  // Default to the busiest platform on the line until the user picks one.
  const activeStopId =
    stopId && stopsForRoute.some((s) => s.stop_id === stopId)
      ? stopId
      : [...stopsForRoute].sort((a, b) => b.arrivals - a.arrivals)[0]?.stop_id ?? null;
  const activeStop = stopsForRoute.find((s) => s.stop_id === activeStopId);
  const detail = useStopWaitTimes(activeStopId ? routeId : null, activeStopId);

  if (summary.loading || stops.loading) return <p className="wait-dashboard">Loading wait times...</p>;

  if (summary.error || stops.error) {
    return (
      <div className="wait-dashboard dashboard-error">
        <p>Could not load wait times: {summary.error || stops.error}</p>
        <p className="dashboard-error-hint">Is the backend API running on localhost:3001?</p>
      </div>
    );
  }

  const coverage = summary.data.coverage;
  if (coverage.arrivals === 0) {
    return (
      <div className="wait-dashboard">
        <h2>How long do you wait for a train?</h2>
        <p className="dashboard-subtitle">
          No arrivals recorded yet. Start the poller with <code>node poller/poll.js</code> in the
          backend folder. Wait times start to appear after about an hour of collection.
        </p>
      </div>
    );
  }

  const linesWithData = new Set(summary.data.lines.map((l) => l.route_id));
  const overall = detail.data?.overall;

  return (
    <div className="wait-dashboard">
      <h2>How long do you wait for a train?</h2>
      <p className="dashboard-subtitle">
        Time between trains at each platform, measured from {coverage.arrivals.toLocaleString()}{" "}
        recorded arrivals over about {coverage.hours_collected} hours of collection. Time when the
        collector was off is not counted.
      </p>

      <section aria-label="Lines overview">
        <h3>By line</h3>
        <div className="line-cards">
          {ROUTES.filter((r) => linesWithData.has(r)).map((r) => {
            const line = summary.data.lines.find((l) => l.route_id === r);
            return (
              <button
                key={r}
                className={r === routeId ? "line-card is-active" : "line-card"}
                onClick={() => {
                  setRouteId(r);
                  setStopId(null);
                }}
              >
                <span className="line-card-name">
                  <RouteDot routeId={r} />
                  {r}
                </span>
                <span className="line-card-value">{fmtMin(line.typical_gap_min)} min</span>
                <span className="line-card-sub">bad day {fmtMin(line.bad_day_gap_min)} min</span>
              </button>
            );
          })}
        </div>
      </section>

      <section aria-label="Stop detail">
        <div className="filters">
          <label>
            Line
            <select
              value={routeId}
              onChange={(e) => {
                setRouteId(e.target.value);
                setStopId(null);
              }}
            >
              {ROUTES.filter((r) => linesWithData.has(r)).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label>
            Stop
            <select value={activeStopId ?? ""} onChange={(e) => setStopId(e.target.value)}>
              {stopsForRoute.map((s) => (
                <option key={s.stop_id} value={s.stop_id}>
                  {s.stop_name} ({directionLabel(s.route_id, s.direction_id)})
                </option>
              ))}
            </select>
          </label>
        </div>

        {activeStop && (
          <h3>
            <RouteDot routeId={routeId} />
            {activeStop.stop_name}, {directionLabel(routeId, activeStop.direction_id).toLowerCase()}
          </h3>
        )}

        {detail.loading && <p className="dashboard-subtitle">Loading stop...</p>}
        {detail.error && <p className="dashboard-error">Could not load this stop: {detail.error}</p>}

        {overall && overall.trains === 0 && (
          <p className="dashboard-subtitle">
            Not enough continuous data at this stop yet. Leave the poller running longer.
          </p>
        )}

        {overall && overall.trains > 0 && (
          <>
            <div className="stat-tiles">
              <div className="stat-tile">
                <span className="stat-value">{fmtMin(overall.typical_gap_min)} min</span>
                <span className="stat-label">Typical gap between trains</span>
              </div>
              <div className="stat-tile">
                <span className="stat-value">{fmtMin(overall.bad_day_gap_min)} min</span>
                <span className="stat-label">Bad day (1 in 10 gaps is longer)</span>
              </div>
              <div className="stat-tile">
                <span className="stat-value">{fmtMin(overall.planned_gap_min)} min</span>
                <span className="stat-label">Planned gap (schedule)</span>
              </div>
              <div className="stat-tile">
                <span className="stat-value">
                  {overall.long_wait_pct == null ? "-" : `${Math.round(overall.long_wait_pct)}%`}
                </span>
                <span className="stat-label">Gaps over 1.5x the planned gap</span>
              </div>
            </div>

            <h3>By hour of day (minutes between trains)</h3>
            <HourlyWaitChart byHour={detail.data.by_hour} />

            <details className="table-view">
              <summary>Show as table</summary>
              <table className="stats-table">
                <thead>
                  <tr>
                    <th className="align-left">Hour</th>
                    <th>Gaps measured</th>
                    <th>Typical (min)</th>
                    <th>Bad day (min)</th>
                    <th>Planned (min)</th>
                    <th>Long gaps</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.data.by_hour.map((row) => (
                    <tr key={row.hour}>
                      <td className="align-left">{hourLabel(row.hour)}</td>
                      <td>{row.trains}</td>
                      <td>{fmtMin(row.typical_gap_min)}</td>
                      <td>{fmtMin(row.bad_day_gap_min)}</td>
                      <td>{fmtMin(row.planned_gap_min)}</td>
                      <td>{row.long_wait_pct == null ? "-" : `${Math.round(row.long_wait_pct)}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>

            <p className="method-note">
              A gap is the time between two trains arriving at this platform. Your average wait is
              about half the gap if you show up at a random time. Gaps over 45 minutes are treated as
              service breaks and left out.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
