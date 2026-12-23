"use client";

import type { ThemeMode } from "@/lib/storage";
import { formatCountdown } from "@/lib/format";

interface HeaderBarProps {
  day: number;
  activeCount: number;
  totalVotes: number;
  endsMs: number;
  nowMs: number;
  onlineCount: number;
  gameStatus: "active" | "finished";
  winnerName: string | null;
  hasGuessedToday: boolean;
  theme: ThemeMode;
  onOpenGuessModal: () => void;
  onToggleTheme: () => void;
}

export function HeaderBar({
  day,
  activeCount,
  totalVotes,
  endsMs,
  nowMs,
  onlineCount,
  gameStatus,
  winnerName,
  hasGuessedToday,
  theme,
  onOpenGuessModal,
  onToggleTheme,
}: HeaderBarProps) {
  const countdown =
    gameStatus === "finished" ? "00:00:00" : formatCountdown(endsMs, nowMs);

  return (
    <header className="top">
      <div className="brand-group">
        <h1 className="brand-title">Last standing state</h1>
        <span className="online-pill" aria-label={`${onlineCount} players online`}>
          <span className="pulse-dot" aria-hidden="true" />
          <strong>{onlineCount.toLocaleString("en-IN")}</strong> online
        </span>
      </div>

      <div className="stats-row">
        <div className="stat-item">
          <span className="stat-value">{day}</span>
          <span className="stat-label">day</span>
        </div>

        <div className="stat-item">
          <span className="stat-value">{activeCount}</span>
          <span className="stat-label">
            {activeCount === 1 ? "state left" : "states left"}
          </span>
        </div>

        <div className="stat-item">
          <span className="stat-value">{totalVotes.toLocaleString("en-IN")}</span>
          <span className="stat-label">secret votes today</span>
        </div>

        <div className="stat-item">
          <span className="stat-value timer">
            {gameStatus === "finished" ? winnerName || "Done" : countdown}
          </span>
          <span className="stat-label">
            {gameStatus === "finished" ? "last standing state" : "until the reveal"}
          </span>
        </div>
      </div>

      <div className="actions-row">
        <button
          type="button"
          className="cta-btn"
          onClick={onOpenGuessModal}
          disabled={gameStatus === "finished"}
        >
          {gameStatus === "finished"
            ? "Season complete"
            : hasGuessedToday
              ? "Guess locked"
              : "Guess who goes next"}
        </button>

        <button
          type="button"
          className="theme-btn"
          onClick={onToggleTheme}
          aria-label={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
          title={
            theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
          }
        >
          {theme === "dark" ? "☀" : "☾"}
        </button>
      </div>
    </header>
  );
}
