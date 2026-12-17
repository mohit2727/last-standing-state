"use client";

import { useMemo, useState } from "react";
import * as d3 from "d3";
import type {
  AdminDailyPoint,
  AdminGuessPoint,
  AdminHourlyPoint,
  AdminOriginPoint,
  AdminTargetPoint,
} from "@/lib/adminTypes";

type DailySeriesKey = "unique_visitors" | "page_views" | "votes" | "guesses";

const SERIES_META: Record<
  DailySeriesKey,
  { label: string; color: string }
> = {
  unique_visitors: { label: "Unique Visitors", color: "#38e57d" },
  page_views: { label: "Page Views", color: "#7c9bff" },
  votes: { label: "Votes", color: "#ff6b4a" },
  guesses: { label: "Guesses", color: "#c6f432" },
};

export function DailyTrendsChart({ data }: { data: AdminDailyPoint[] }) {
  const [visible, setVisible] = useState<Record<DailySeriesKey, boolean>>({
    unique_visitors: true,
    page_views: true,
    votes: true,
    guesses: true,
  });
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const height = 270;
  const margin = { top: 18, right: 20, bottom: 34, left: 46 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const activeKeys = (Object.keys(SERIES_META) as DailySeriesKey[]).filter(
    (k) => visible[k]
  );

  const { xScale, yScale, paths, yTicks } = useMemo(() => {
    const safeData = data.length > 0 ? data : [];
    const xs = d3
      .scalePoint<number>()
      .domain(safeData.map((_, i) => i))
      .range([0, innerW])
      .padding(0.25);

    let maxVal = 5;
    for (const d of safeData) {
      for (const k of activeKeys) {
        if (d[k] > maxVal) maxVal = d[k];
      }
    }

    const ys = d3
      .scaleLinear()
      .domain([0, Math.ceil(maxVal * 1.15)])
      .nice()
      .range([innerH, 0]);

    const lineGen = (key: DailySeriesKey) =>
      d3
        .line<AdminDailyPoint>()
        .x((_, i) => xs(i) ?? 0)
        .y((d) => ys(d[key]))
        .curve(d3.curveMonotoneX)(safeData) || "";

    const computedPaths = activeKeys.map((k) => ({
      key: k,
      color: SERIES_META[k].color,
      d: lineGen(k),
      avg:
        safeData.length > 0
          ? safeData.reduce((acc, row) => acc + row[k], 0) / safeData.length
          : 0,
    }));

    return {
      xScale: xs,
      yScale: ys,
      paths: computedPaths,
      yTicks: ys.ticks(4),
    };
  }, [data, activeKeys, innerW, innerH]);

  const hovered = hoverIdx !== null ? data[hoverIdx] || null : null;

  return (
    <div className="admin-card">
      <div className="admin-card-head">
        <div>
          <h3 className="admin-card-title">Daily Traffic, Votes &amp; Guesses</h3>
          <p className="muted-copy">
            UTC day timeline with average dashed baseline
          </p>
        </div>
        <div className="admin-legend">
          {(Object.keys(SERIES_META) as DailySeriesKey[]).map((key) => (
            <button
              key={key}
              type="button"
              className={`legend-chip ${visible[key] ? "on" : ""}`}
              onClick={() =>
                setVisible((prev) => ({ ...prev, [key]: !prev[key] }))
              }
            >
              <span
                className="legend-dot"
                style={{ background: SERIES_META[key].color }}
              />
              {SERIES_META[key].label}
            </button>
          ))}
        </div>
      </div>

      {data.length === 0 ? (
        <p className="muted-copy" style={{ padding: "24px 0" }}>
          No daily data recorded yet.
        </p>
      ) : (
        <div className="chart-wrap">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="chart-svg"
            role="img"
            aria-label="Daily visits, votes, and guesses line chart"
          >
            <g transform={`translate(${margin.left},${margin.top})`}>
              {yTicks.map((t) => (
                <g key={t} transform={`translate(0,${yScale(t)})`}>
                  <line x1={0} x2={innerW} className="chart-grid-line" />
                  <text x={-8} dy="0.32em" textAnchor="end" className="chart-axis-text">
                    {t}
                  </text>
                </g>
              ))}

              {paths.map((p) => (
                <g key={p.key}>
                  <line
                    x1={0}
                    x2={innerW}
                    y1={yScale(p.avg)}
                    y2={yScale(p.avg)}
                    stroke={p.color}
                    strokeOpacity={0.28}
                    strokeDasharray="4 4"
                  />
                  <path
                    d={p.d}
                    fill="none"
                    stroke={p.color}
                    strokeWidth={2.5}
                  />
                </g>
              ))}

              {data.map((d, i) => {
                const x = xScale(i) ?? 0;
                const showLabel =
                  data.length <= 10 ||
                  i === 0 ||
                  i === data.length - 1 ||
                  i % Math.ceil(data.length / 8) === 0;

                return (
                  <g key={d.date}>
                    {showLabel && (
                      <text
                        x={x}
                        y={innerH + 20}
                        textAnchor="middle"
                        className="chart-axis-text"
                      >
                        {d.date.slice(5)}
                      </text>
                    )}

                    {activeKeys.map((k) => (
                      <circle
                        key={`${d.date}-${k}`}
                        cx={x}
                        cy={yScale(d[k])}
                        r={hoverIdx === i ? 5 : 3.2}
                        fill={SERIES_META[k].color}
                      />
                    ))}

                    <rect
                      x={x - Math.max(14, innerW / Math.max(2, data.length * 2))}
                      y={0}
                      width={Math.max(28, innerW / Math.max(1, data.length))}
                      height={innerH}
                      fill="transparent"
                      onMouseEnter={() => setHoverIdx(i)}
                      onMouseLeave={() => setHoverIdx(null)}
                    />
                  </g>
                );
              })}
            </g>
          </svg>

          {hovered && (
            <div className="chart-hover-bar">
              <strong>
                {hovered.date}
                {hovered.day_number ? ` (Day ${hovered.day_number})` : ""}
              </strong>
              <span>Views: {hovered.page_views}</span>
              <span>Unique: {hovered.unique_visitors}</span>
              <span>Votes: {hovered.votes}</span>
              <span>Guesses: {hovered.guesses}</span>
              {hovered.eliminated_name && (
                <span style={{ color: "var(--red)" }}>
                  Out: {hovered.eliminated_name}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function HourlyActivityChart({ data }: { data: AdminHourlyPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const width = 760;
  const height = 220;
  const margin = { top: 14, right: 16, bottom: 30, left: 38 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const { xScale, yScale, yTicks } = useMemo(() => {
    const xs = d3
      .scaleBand<number>()
      .domain(data.map((_, i) => i))
      .range([0, innerW])
      .padding(0.24);

    let maxVal = 4;
    for (const d of data) {
      maxVal = Math.max(maxVal, d.visitors, d.votes, d.guesses);
    }

    const ys = d3
      .scaleLinear()
      .domain([0, Math.ceil(maxVal * 1.15)])
      .nice()
      .range([innerH, 0]);

    return { xScale: xs, yScale: ys, yTicks: ys.ticks(4) };
  }, [data, innerW, innerH]);

  const hovered = hoverIdx !== null ? data[hoverIdx] || null : null;

  return (
    <div className="admin-card">
      <div className="admin-card-head">
        <div>
          <h3 className="admin-card-title">Last 24 Hours Pulse (UTC)</h3>
          <p className="muted-copy">
            Hourly new visitors, votes, and predictions
          </p>
        </div>
        <div className="admin-legend">
          <span className="legend-chip on">
            <span className="legend-dot" style={{ background: "#38e57d" }} />
            Visitors
          </span>
          <span className="legend-chip on">
            <span className="legend-dot" style={{ background: "#ff6b4a" }} />
            Votes
          </span>
          <span className="legend-chip on">
            <span className="legend-dot" style={{ background: "#c6f432" }} />
            Guesses
          </span>
        </div>
      </div>

      <div className="chart-wrap">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="chart-svg"
          role="img"
          aria-label="Last 24 hours hourly activity bar chart"
        >
          <g transform={`translate(${margin.left},${margin.top})`}>
            {yTicks.map((t) => (
              <g key={t} transform={`translate(0,${yScale(t)})`}>
                <line x1={0} x2={innerW} className="chart-grid-line" />
                <text x={-6} dy="0.32em" textAnchor="end" className="chart-axis-text">
                  {t}
                </text>
              </g>
            ))}

            {data.map((d, i) => {
              const bx = xScale(i) ?? 0;
              const bw = xScale.bandwidth();
              const subW = Math.max(2, bw / 3);
              return (
                <g
                  key={d.hour}
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                >
                  <rect
                    x={bx}
                    y={yScale(d.visitors)}
                    width={subW}
                    height={Math.max(0, innerH - yScale(d.visitors))}
                    fill="#38e57d"
                    rx={2}
                  />
                  <rect
                    x={bx + subW}
                    y={yScale(d.votes)}
                    width={subW}
                    height={Math.max(0, innerH - yScale(d.votes))}
                    fill="#ff6b4a"
                    rx={2}
                  />
                  <rect
                    x={bx + subW * 2}
                    y={yScale(d.guesses)}
                    width={subW}
                    height={Math.max(0, innerH - yScale(d.guesses))}
                    fill="#c6f432"
                    rx={2}
                  />
                  {i % 3 === 0 && (
                    <text
                      x={bx + bw / 2}
                      y={innerH + 18}
                      textAnchor="middle"
                      className="chart-axis-text"
                    >
                      {d.hour}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {hovered && (
          <div className="chart-hover-bar">
            <strong>{hovered.hour} UTC</strong>
            <span>New Visitors: {hovered.visitors}</span>
            <span>Votes: {hovered.votes}</span>
            <span>Guesses: {hovered.guesses}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function HorizontalRankChart({
  title,
  subtitle,
  items,
  barColor,
  emptyLabel,
}: {
  title: string;
  subtitle: string;
  items: Array<{ key: string; label: string; value: number; secondary?: string }>;
  barColor: string;
  emptyLabel: string;
}) {
  const maxVal = items.reduce((m, it) => Math.max(m, it.value), 1);

  return (
    <div className="admin-card">
      <div className="admin-card-head">
        <div>
          <h3 className="admin-card-title">{title}</h3>
          <p className="muted-copy">{subtitle}</p>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="muted-copy" style={{ padding: "18px 0" }}>
          {emptyLabel}
        </p>
      ) : (
        <div className="hbar-list">
          {items.map((item, idx) => {
            const pct = Math.max(4, Math.round((item.value / maxVal) * 100));
            return (
              <div key={item.key} className="hbar-row">
                <div className="hbar-head">
                  <span>
                    {idx + 1}. <strong>{item.label}</strong>
                  </span>
                  <span className="hbar-val">
                    {item.value.toLocaleString("en-IN")}
                    {item.secondary ? (
                      <small className="muted-copy"> · {item.secondary}</small>
                    ) : null}
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{ width: `${pct}%`, background: barColor }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SecretBallotPanel({
  targets,
  guesses,
  origins,
}: {
  targets: AdminTargetPoint[];
  guesses: AdminGuessPoint[];
  origins: AdminOriginPoint[];
}) {
  return (
    <div className="admin-three-grid">
      <HorizontalRankChart
        title="Secret Ballot Today"
        subtitle="Live votes per targeted state (admin only)"
        items={targets.map((t) => ({
          key: t.code,
          label: t.name,
          value: t.votes,
        }))}
        barColor="var(--red)"
        emptyLabel="No votes cast today yet."
      />

      <HorizontalRankChart
        title="Top Guesses Today"
        subtitle="States players think will go next"
        items={guesses.map((g) => ({
          key: g.code,
          label: g.name,
          value: g.guesses,
        }))}
        barColor="var(--gfill)"
        emptyLabel="No guesses locked today yet."
      />

      <HorizontalRankChart
        title="Top Visitor & Voter Origins"
        subtitle="Where traffic and votes originate"
        items={origins.map((o) => ({
          key: o.label,
          label: o.label,
          value: o.visitors,
          secondary: `${o.votes} votes`,
        }))}
        barColor="#38e57d"
        emptyLabel="No visitor origin data yet."
      />
    </div>
  );
}
