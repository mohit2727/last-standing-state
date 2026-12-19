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
        <a
          href="https://mohitacharya.pages.dev/"
          target="_blank"
          rel="noopener noreferrer"
          className="made-by-pill"
          aria-label="Made by Mohit Acharya — open personal portfolio in a new tab"
          title="Portfolio · mohitacharya.pages.dev"
        >
          <span>Made by</span>
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            <polyline points="15 3 21 3 21 9" />
            <line x1="10" y1="14" x2="21" y2="3" />
          </svg>
        </a>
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
