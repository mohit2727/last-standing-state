"use client";

import { formatCompactNumber, formatRelativeAge } from "@/lib/format";
import type {
  LiveVoteItem,
  StateInfo,
  TalliedRoundSummary,
} from "@/lib/types";

interface SidebarPanelProps {
  statesByCode: Map<string, StateInfo>;
  myVote: string | null;
  myGuess: string | null;
  streak: number;
  lastReveal: TalliedRoundSummary | null;
  lastGuess: { day: number; state: string; correct: boolean | null } | null;
  graveyard: TalliedRoundSummary[];
  liveItems: LiveVoteItem[];
  nowMs: number;
  onSelectState: (code: string) => void;
}

export function SidebarPanel({
  statesByCode,
  myVote,
  myGuess,
  streak,
  lastReveal,
  lastGuess,
  graveyard,
  liveItems,
  nowMs,
  onSelectState,
}: SidebarPanelProps) {
  const myVoteName = myVote ? statesByCode.get(myVote)?.name || myVote : null;
  const myGuessName = myGuess ? statesByCode.get(myGuess)?.name || myGuess : null;

  const latestGrave = graveyard[0] || null;
  const olderGraves = graveyard.slice(1);

  return (
    <aside className="sidebar" aria-label="Game summary and live feed">
      <section>
        <h2 className="sec-title">Your picks today</h2>
        <div className="pick-list">
          <div className="pick-row">
            <span className="swatch red" aria-hidden="true" />
            <span>
              Vote out: <strong>{myVoteName || "not yet"}</strong>
            </span>
          </div>
          <div className="pick-row">
            <span className="swatch lime" aria-hidden="true" />
            <span>
              Your guess: <strong>{myGuessName || "not yet"}</strong>
            </span>
          </div>
          <div className="pick-row">
            <span className="streak-num">{streak}</span>
            <span>day streak of correct guesses</span>
          </div>
        </div>
      </section>

      {lastReveal && (
        <section>
          <h2 className="sec-title">Day {lastReveal.day} reveal</h2>
          <div className="reveal-card">
            {lastReveal.eliminatedName ? (
              <>
                <div className="elim-strike">{lastReveal.eliminatedName}</div>
                <p className="muted-copy">
                  is out. Top {lastReveal.top.length} most-voted:
                </p>
              </>
            ) : (
              <p className="muted-copy">No votes were cast on day {lastReveal.day}.</p>
            )}

            {lastReveal.top.length > 0 && (
              <div className="top-bars">
                {lastReveal.top.map((item, idx) => {
                  const maxVotes = lastReveal.top[0]?.votes || 1;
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
                {lastReveal.total.toLocaleString("en-IN")} votes in total
                {lastReveal.guessers > 0
                  ? ` · ${Math.round(
                      (lastReveal.right / lastReveal.guessers) * 100
                    )}% of players guessed right`
                  : ""}
              </span>
              <div
                className={`guess-banner ${
                  lastGuess?.correct ? "hit" : ""
                }`}
              >
                {!lastGuess
                  ? `You didn't guess on day ${lastReveal.day}.`
                  : lastGuess.correct
                    ? `Your guess (${
                        statesByCode.get(lastGuess.state)?.name || lastGuess.state
                      }) was right!`
                    : `You guessed ${
                        statesByCode.get(lastGuess.state)?.name || lastGuess.state
                      } — better luck today.`}
              </div>
            </div>
          </div>
        </section>
      )}

      <section>
        <h2 className="sec-title">Graveyard</h2>
        {graveyard.length === 0 ? (
          <div className="reveal-card">
            <p className="muted-copy">
              All 36 states &amp; UTs are still standing. First elimination at
              00:00 UTC.
            </p>
          </div>
        ) : (
          <div className="graveyard-list">
            {latestGrave && latestGrave.eliminated && (
              <div className="reveal-card">
                <button
                  type="button"
                  onClick={() => onSelectState(latestGrave.eliminated!)}
                  style={{
                    background: "none",
                    border: 0,
                    padding: 0,
                    textAlign: "left",
                    cursor: "pointer",
                    width: "100%",
                  }}
                >
                  <div className="elim-strike">
                    Day {latestGrave.day} · {latestGrave.eliminatedName}
                  </div>
                </button>
                {latestGrave.top[0] && (
                  <p className="muted-copy">
                    {latestGrave.top[0].votes.toLocaleString("en-IN")} votes
                  </p>
                )}
              </div>
            )}

            {olderGraves.length > 0 && (
              <div className="grave-compact-wrap">
                {olderGraves.map(
                  (g) =>
                    g.eliminated && (
                      <button
                        key={g.day}
                        type="button"
                        className="grave-chip"
                        onClick={() => onSelectState(g.eliminated!)}
                      >
                        Day {g.day} · <span>{g.eliminatedName}</span>
                      </button>
                    )
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <section>
        <h2 className="sec-title">
          Live votes <span className="pulse-dot red" aria-hidden="true" />
        </h2>
        <div className="live-feed" aria-live="polite">
          {liveItems.length === 0 ? (
            <p className="muted-copy">
              Waiting for the next secret vote to appear here...
            </p>
          ) : (
            liveItems.map((item) => {
              const targetName =
                statesByCode.get(item.to)?.name || item.to;
              return (
                <div key={item.id} className="feed-item">
                  <span>
                    someone from <strong>{item.from}</strong> voted out{" "}
                    <span className="feed-target">{targetName}</span>
                  </span>
                  <span className="feed-age">
                    {formatRelativeAge(item.at, nowMs)}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </section>
    </aside>
  );
}
