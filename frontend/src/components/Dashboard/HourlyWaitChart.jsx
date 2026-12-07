import { useState } from "react";
import { hourLabel } from "./hourLabel";

// Service runs from about 5am to 1am, so hours are shown in that order.
const SERVICE_HOURS = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1];
const MIN_TRAINS = 5; // fewer gaps than this in an hour is too small a sample to trust

const WIDTH = 720;
const HEIGHT = 260;
const MARGIN = { top: 16, right: 12, bottom: 32, left: 40 };
const PLOT_W = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_H = HEIGHT - MARGIN.top - MARGIN.bottom;

const fmt = (minutes) => (minutes == null ? "-" : `${minutes.toFixed(1)} min`);

export default function HourlyWaitChart({ byHour }) {
  const [hovered, setHovered] = useState(null);
  const rowByHour = new Map(byHour.map((row) => [row.hour, row]));

  const maxValue = Math.max(
    5,
    ...byHour.map((r) => Math.max(r.bad_day_gap_min ?? 0, r.planned_gap_min ?? 0))
  );
  const yMax = Math.ceil((maxValue * 1.1) / 5) * 5;
  const y = (minutes) => MARGIN.top + PLOT_H - (minutes / yMax) * PLOT_H;
  const slot = PLOT_W / SERVICE_HOURS.length;
  const barW = Math.min(18, slot * 0.55);
  const ticks = [];
  for (let t = 0; t <= yMax; t += 5) ticks.push(t);

  const hoveredRow = hovered == null ? null : rowByHour.get(hovered);
  const hoveredIndex = SERVICE_HOURS.indexOf(hovered);

  return (
    <div className="hourly-chart">
      <div className="chart-legend" aria-hidden="true">
        <span><i className="key key-bar" /> Typical gap</span>
        <span><i className="key key-whisker" /> Bad day (1 in 10 gaps is longer)</span>
        <span><i className="key key-planned" /> Planned gap</span>
        <span><i className="key key-small" /> Fewer than {MIN_TRAINS} trains seen</span>
      </div>

      <div className="chart-frame">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label="Minutes between trains by hour of day: typical, bad-day and planned"
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                className="grid-line"
                x1={MARGIN.left}
                x2={WIDTH - MARGIN.right}
                y1={y(t)}
                y2={y(t)}
              />
              <text className="axis-label" x={MARGIN.left - 8} y={y(t) + 4} textAnchor="end">
                {t}
              </text>
            </g>
          ))}

          {SERVICE_HOURS.map((hour, i) => {
            const cx = MARGIN.left + slot * i + slot / 2;
            const row = rowByHour.get(hour);
            const showLabel = i % 2 === 0;
            return (
              <g key={hour}>
                {showLabel && (
                  <text className="axis-label" x={cx} y={HEIGHT - 10} textAnchor="middle">
                    {hourLabel(hour)}
                  </text>
                )}
                {row && (
                  <g className={hovered === hour ? "hour-group is-hovered" : "hour-group"}>
                    <line
                      className="whisker"
                      x1={cx}
                      x2={cx}
                      y1={y(row.typical_gap_min)}
                      y2={y(row.bad_day_gap_min)}
                    />
                    <line
                      className="whisker-cap"
                      x1={cx - 4}
                      x2={cx + 4}
                      y1={y(row.bad_day_gap_min)}
                      y2={y(row.bad_day_gap_min)}
                    />
                    <path
                      className={row.trains < MIN_TRAINS ? "bar bar-small" : "bar"}
                      d={roundedTopBar(cx - barW / 2, y(row.typical_gap_min), barW, y(0))}
                    />
                    {row.planned_gap_min != null && (
                      <line
                        className="planned"
                        x1={cx - barW / 2 - 4}
                        x2={cx + barW / 2 + 4}
                        y1={y(row.planned_gap_min)}
                        y2={y(row.planned_gap_min)}
                      />
                    )}
                  </g>
                )}
                {row && (
                  <rect
                    className="hit-area"
                    x={MARGIN.left + slot * i}
                    y={MARGIN.top}
                    width={slot}
                    height={PLOT_H}
                    tabIndex={0}
                    aria-label={`${hourLabel(hour)}: typical ${fmt(row.typical_gap_min)}`}
                    onPointerEnter={() => setHovered(hour)}
                    onPointerLeave={() => setHovered(null)}
                    onFocus={() => setHovered(hour)}
                    onBlur={() => setHovered(null)}
                  />
                )}
              </g>
            );
          })}

          <line className="baseline" x1={MARGIN.left} x2={WIDTH - MARGIN.right} y1={y(0)} y2={y(0)} />
        </svg>

        {hoveredRow && (
          <div
            className="chart-tooltip"
            style={{
              left: `${((MARGIN.left + slot * hoveredIndex + slot / 2) / WIDTH) * 100}%`,
            }}
          >
            <div className="tooltip-title">{hourLabel(hovered)} hour</div>
            <div><strong>{fmt(hoveredRow.typical_gap_min)}</strong> typical gap</div>
            <div><strong>{fmt(hoveredRow.bad_day_gap_min)}</strong> bad day</div>
            <div><strong>{fmt(hoveredRow.planned_gap_min)}</strong> planned</div>
            <div className="tooltip-note">
              {hoveredRow.trains} {hoveredRow.trains === 1 ? "gap" : "gaps"} measured
              {hoveredRow.trains < MIN_TRAINS ? " (small sample)" : ""}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// A bar with 4px rounded corners at the top and a square base on the axis.
function roundedTopBar(x, top, width, base) {
  const height = base - top;
  const r = Math.min(4, width / 2, Math.max(0, height));
  return [
    `M${x},${base}`,
    `V${top + r}`,
    `Q${x},${top} ${x + r},${top}`,
    `H${x + width - r}`,
    `Q${x + width},${top} ${x + width},${top + r}`,
    `V${base}`,
    "Z",
  ].join(" ");
}
