"use client";

import { useMemo } from "react";
import * as d3 from "d3";
import type { IndiaStateCollection } from "@/lib/mapData";
import { formatCompactNumber } from "@/lib/format";
import type { StateInfo, TalliedRoundSummary } from "@/lib/types";

interface RevealModalProps {
  open: boolean;
  reveal: TalliedRoundSummary;
  geoJson: IndiaStateCollection | null;
  statesByCode: Map<string, StateInfo>;
  lastGuess: { day: number; state: string; correct: boolean | null } | null;
  gameStatus: "active" | "finished";
  winnerCode: string | null;
  onClose: () => void;
}

export function RevealModal({
  open,
  reveal,
  geoJson,
  statesByCode,
  lastGuess,
  gameStatus,
  winnerCode,
  onClose,
}: RevealModalProps) {
  const silhouettePath = useMemo(() => {
    if (!geoJson) return null;
    const targetCode =
      gameStatus === "finished" && winnerCode ? winnerCode : reveal.eliminated;
    if (!targetCode) return null;

    const feature = geoJson.features.find(
      (f) => String(f.id || f.properties.code) === targetCode
    );
    if (!feature) return null;

    const projection = d3
      .geoMercator()
      .fitExtent(
        [
          [8, 8],
          [112, 92],
        ],
        feature
      );
    return d3.geoPath().projection(projection)(feature);
  }, [geoJson, gameStatus, winnerCode, reveal.eliminated]);

  if (!open) return null;

  const winnerName = winnerCode
    ? statesByCode.get(winnerCode)?.name || winnerCode
    : null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reveal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Close reveal modal"
        >
          ×
        </button>

        {silhouettePath && (
          <div className="silhouette-box" aria-hidden="true">
            <svg width="120" height="100" viewBox="0 0 120 100">
              <path
                d={silhouettePath}
                fill="none"
                stroke={gameStatus === "finished" ? "var(--gfill)" : "var(--red)"}
                strokeWidth="2"
                strokeDasharray="4 4"
              />
            </svg>
          </div>
        )}

        <p className="muted-copy" style={{ textAlign: "center" }}>
          {gameStatus === "finished"
            ? "Season complete — last standing state"
            : `Day ${reveal.day} is over. Everyone voted out`}
        </p>

        <h2 id="reveal-modal-title" className="modal-heading">
          {gameStatus === "finished"
            ? winnerName || "Winner crowned"
            : reveal.eliminatedName || "No elimination"}
        </h2>

        <div
          className={`guess-banner ${lastGuess?.correct ? "hit" : ""}`}
          style={{ textAlign: "center", marginTop: 12 }}
        >
          {!lastGuess
            ? `You didn't guess on day ${reveal.day}.`
            : lastGuess.correct
              ? `Spot on! You guessed ${
                  statesByCode.get(lastGuess.state)?.name || lastGuess.state
                }.`
              : `You guessed ${
                  statesByCode.get(lastGuess.state)?.name || lastGuess.state
                }.`}
        </div>

        {reveal.top.length > 0 && (
          <div className="top-bars" style={{ marginTop: 16 }}>
            {reveal.top.map((item, idx) => {
              const maxVotes = reveal.top[0]?.votes || 1;
              const pct = Math.max(4, Math.round((item.votes / maxVotes) * 100));
              const originsText = item.origins
                .slice(0, 3)
                .map((o) => `${o.label} ${formatCompactNumber(o.votes)}`)
                .join(" · ");

              return (
                <div key={item.id}>
                  <div className="bar-head">
                    <span>
                      {idx + 1} &nbsp; {item.name}
                    </span>
                    <span>{item.votes.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="bar-track">
                    <div
                      className={`bar-fill ${idx === 0 ? "winner" : ""}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {originsText && (
                    <div className="bar-sub">most from {originsText}</div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="reveal-footer">
          <span>
            {reveal.total.toLocaleString("en-IN")} votes in total
            {reveal.guessers > 0
              ? ` · ${Math.round(
                  (reveal.right / reveal.guessers) * 100
                )}% of players guessed right`
              : ""}
          </span>
        </div>

        <button
          type="button"
          className="modal-primary-btn"
          onClick={onClose}
        >
          {gameStatus === "finished" ? "View final map" : "Play today"}
        </button>
      </div>
    </div>
  );
}
