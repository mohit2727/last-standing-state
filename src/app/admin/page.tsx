"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DailyTrendsChart,
  HourlyActivityChart,
  SecretBallotPanel,
} from "@/components/admin/AdminCharts";
import type {
  AdminMetricsPayload,
  AdminResetResult,
} from "@/lib/adminTypes";
import { formatRelativeAge } from "@/lib/format";
import {
  getStoredTheme,
  setStoredTheme,
  type ThemeMode,
} from "@/lib/storage";

const ADMIN_SESSION_KEY = "lss_admin_token";

export default function AdminPage() {
  const [token, setToken] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [metrics, setMetrics] = useState<AdminMetricsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [theme, setTheme] = useState<ThemeMode>("dark");

  const [activityFilter, setActivityFilter] = useState("");
  const [reasonsOnly, setReasonsOnly] = useState(false);
  const [moderatingId, setModeratingId] = useState<number | null>(null);
  const [resetConfirm, setResetConfirm] = useState("");
  const [clearTrafficOnReset, setClearTrafficOnReset] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [resetStatus, setResetStatus] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadMetrics = useCallback(async (adminToken: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/metrics", {
        headers: {
          Authorization: `Bearer ${adminToken}`,
        },
        cache: "no-store",
      });

      const body = (await res.json().catch(() => ({}))) as
        | AdminMetricsPayload
        | { error?: string };

      if (!res.ok) {
        const msg =
          (body as { error?: string }).error ||
          `Authorization failed (${res.status})`;
        if (res.status === 401) {
          window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
          setToken("");
          setMetrics(null);
        }
        setAuthError(msg);
        return false;
      }

      setMetrics(body as AdminMetricsPayload);
      setAuthError(null);
      return true;
    } catch {
      setAuthError("Unable to reach admin metrics API.");
      return false;
    } finally {
      setLoading(false);
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    setTheme(getStoredTheme());
    try {
      const saved = window.sessionStorage.getItem(ADMIN_SESSION_KEY);
      if (saved) {
        setToken(saved);
        loadMetrics(saved);
      } else {
        setAuthChecking(false);
      }
    } catch {
      setAuthChecking(false);
    }
  }, [loadMetrics]);

  useEffect(() => {
    if (!token || !autoRefresh) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadMetrics(token);
      }
    }, 15_000);
    return () => window.clearInterval(id);
  }, [token, autoRefresh, loadMetrics]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = tokenInput.trim();
    if (!candidate) {
      setAuthError("Enter your admin passphrase.");
      return;
    }
    const ok = await loadMetrics(candidate);
    if (ok) {
      setToken(candidate);
      setTokenInput("");
      try {
        window.sessionStorage.setItem(ADMIN_SESSION_KEY, candidate);
      } catch {
        // ignore storage errors
      }
    }
  };

  const handleSignOut = () => {
    try {
      window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
    setToken("");
    setMetrics(null);
    setAuthError(null);
  };

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setStoredTheme(next);
  };

  const handleClearReason = async (voteId: number) => {
    if (!token) return;
    setModeratingId(voteId);
    try {
      const res = await fetch(`/api/admin/reason?id=${voteId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        setMetrics((prev) =>
          prev
            ? {
                ...prev,
                recent_activity: prev.recent_activity.map((item) =>
                  item.id === voteId ? { ...item, reason: null } : item
                ),
              }
            : prev
        );
      }
    } finally {
      setModeratingId(null);
    }
  };

  const handleResetSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || resetConfirm.trim().toUpperCase() !== "RESET") return;
    setResetting(true);
    setResetStatus(null);
    try {
      const res = await fetch("/api/admin/reset", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          confirm: "RESET",
          clearTraffic: clearTrafficOnReset,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as
        | AdminResetResult
        | { error?: string };

      if (!res.ok) {
        setResetStatus({
          kind: "err",
          text:
            (body as { error?: string }).error ||
            `Reset failed (${res.status})`,
        });
        return;
      }

      const result = body as AdminResetResult;
      setResetConfirm("");
      setResetStatus({
        kind: "ok",
        text: `Fresh start ready on Day ${result.current_day}: cleared ${result.votes_cleared} votes, ${result.guesses_cleared} guesses, ${result.rounds_cleared} rounds, restored ${result.states_restored} states${clearTrafficOnReset ? `, cleared ${result.traffic_cleared} traffic days` : ""}.`,
      });
      await loadMetrics(token);
    } catch {
      setResetStatus({
        kind: "err",
        text: "Network error while resetting season data.",
      });
    } finally {
      setResetting(false);
    }
  };

  const filteredActivity = useMemo(() => {
    if (!metrics) return [];
    const q = activityFilter.trim().toLowerCase();
    return metrics.recent_activity.filter((row) => {
      if (reasonsOnly && !row.reason) return false;
      if (!q) return true;
      return (
        row.target_name.toLowerCase().includes(q) ||
        row.origin_label.toLowerCase().includes(q) ||
        (row.reason || "").toLowerCase().includes(q)
      );
    });
  }, [metrics, activityFilter, reasonsOnly]);

  if (authChecking) {
    return (
      <div className="admin-shell admin-center">
        <div className="admin-login-card">
          <h1 className="brand-title">Admin console</h1>
          <p className="muted-copy" style={{ marginTop: 8 }}>
            Checking session...
          </p>
        </div>
      </div>
    );
  }

  if (!token || !metrics) {
    return (
      <div className="admin-shell admin-center">
        <form className="admin-login-card" onSubmit={handleLogin}>
          <div className="admin-login-head">
            <h1 className="brand-title">Admin console</h1>
            <Link href="/" className="admin-link-btn">
              ← Live map
            </Link>
          </div>
          <p className="muted-copy" style={{ marginTop: 8 }}>
            Monitor live traffic, daily averages, secret ballot counts, and
            moderation.
          </p>

          <label className="admin-field-label" htmlFor="admin-pass-input">
            Admin passphrase
          </label>
          <div className="admin-pass-row">
            <input
              id="admin-pass-input"
              type={showPass ? "text" : "password"}
              className="admin-input"
              value={tokenInput}
              placeholder="Enter ADMIN_TOKEN"
              autoFocus
              onChange={(e) => setTokenInput(e.target.value)}
            />
            <button
              type="button"
              className="admin-link-btn"
              onClick={() => setShowPass((v) => !v)}
            >
              {showPass ? "Hide" : "Show"}
            </button>
          </div>

          {authError && <p className="card-error">{authError}</p>}

          <button
            type="submit"
            className="modal-primary-btn lime"
            disabled={loading}
          >
            {loading ? "Verifying..." : "Open dashboard"}
          </button>
        </form>
      </div>
    );
  }

  const s = metrics.summary;
  const conversionPct =
    s.today_unique_visitors > 0
      ? Math.min(100, Math.round((s.today_votes / s.today_unique_visitors) * 100))
      : 0;

  return (
    <div className="admin-shell">
      <header className="top">
        <div className="brand-group">
          <h1 className="brand-title">Last standing admin</h1>
          <span className="online-pill">
            <span className="pulse-dot" aria-hidden="true" />
            <strong>{s.online_now.toLocaleString("en-IN")}</strong> online
          </span>
          <Link href="/" className="admin-link-btn">
            ← Live map
          </Link>
        </div>

        <div className="actions-row">
          <button
            type="button"
            className={`admin-link-btn ${autoRefresh ? "active" : ""}`}
            onClick={() => setAutoRefresh((v) => !v)}
          >
            {autoRefresh ? "Auto: 15s" : "Auto: Off"}
          </button>

          <button
            type="button"
            className="admin-link-btn"
            onClick={() => loadMetrics(token)}
            disabled={loading}
          >
            {loading ? "Syncing..." : "Refresh"}
          </button>

          <button
            type="button"
            className="theme-btn"
            onClick={handleToggleTheme}
            aria-label="Toggle theme"
          >
            {theme === "dark" ? "☀" : "☾"}
          </button>

          <button
            type="button"
            className="admin-link-btn danger"
            onClick={handleSignOut}
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="admin-container">
        {authError && (
          <div className="admin-alert">{authError}</div>
        )}

        <section className="admin-kpi-grid" aria-label="Key metrics">
          <div className="kpi-card">
            <span className="kpi-label">Total Page Visits</span>
            <span className="kpi-val">
              {s.total_page_views.toLocaleString("en-IN")}
            </span>
            <span className="kpi-sub">
              {s.today_page_views.toLocaleString("en-IN")} today
            </span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">Unique Daily Visitors</span>
            <span className="kpi-val" style={{ color: "var(--green)" }}>
              {s.total_unique_visitors.toLocaleString("en-IN")}
            </span>
            <span className="kpi-sub">
              {s.today_unique_visitors.toLocaleString("en-IN")} today
            </span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">Avg Visits / Day</span>
            <span className="kpi-val">
              {Number(s.avg_daily_visits).toLocaleString("en-IN")}
            </span>
            <span className="kpi-sub">
              {Number(s.avg_daily_unique_visitors).toLocaleString("en-IN")}{" "}
              unique/day
            </span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">Total Votes</span>
            <span className="kpi-val" style={{ color: "var(--red)" }}>
              {s.total_votes_all_time.toLocaleString("en-IN")}
            </span>
            <span className="kpi-sub">
              {s.today_votes.toLocaleString("en-IN")} today ·{" "}
              {Number(s.avg_daily_votes).toLocaleString("en-IN")}/day avg
            </span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">Total Guesses</span>
            <span className="kpi-val" style={{ color: "var(--acc)" }}>
              {s.total_guesses_all_time.toLocaleString("en-IN")}
            </span>
            <span className="kpi-sub">
              {s.today_guesses.toLocaleString("en-IN")} today ·{" "}
              {Number(s.avg_daily_guesses).toLocaleString("en-IN")}/day avg
            </span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">Today Vote Conversion</span>
            <span className="kpi-val">{conversionPct}%</span>
            <span className="kpi-sub">Votes per unique visitor today</span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">Guess Accuracy</span>
            <span className="kpi-val">{s.guess_accuracy_pct}%</span>
            <span className="kpi-sub">Best streak: {s.top_streak} days</span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">Game Progress</span>
            <span className="kpi-val">Day {s.current_day}</span>
            <span className="kpi-sub">
              {s.active_states} active · {s.eliminated_states} eliminated
            </span>
          </div>
        </section>

        <DailyTrendsChart data={metrics.daily_series} />

        <HourlyActivityChart data={metrics.hourly_series} />

        <SecretBallotPanel
          targets={metrics.today_targets}
          guesses={metrics.today_guesses}
          origins={metrics.top_origins}
        />

        <section className="admin-card">
          <div className="admin-card-head">
            <div>
              <h3 className="admin-card-title">
                Recent Vote Activity &amp; Reason Moderation
              </h3>
              <p className="muted-copy">
                Latest 40 votes across the game with instant reason removal
              </p>
            </div>
            <div className="admin-table-controls">
              <input
                type="text"
                className="admin-input compact"
                value={activityFilter}
                placeholder="Filter state, origin, or reason..."
                onChange={(e) => setActivityFilter(e.target.value)}
              />
              <button
                type="button"
                className={`admin-link-btn ${reasonsOnly ? "active" : ""}`}
                onClick={() => setReasonsOnly((v) => !v)}
              >
                {reasonsOnly ? "Reasons only ✓" : "Reasons only"}
              </button>
            </div>
          </div>

          {filteredActivity.length === 0 ? (
            <p className="muted-copy" style={{ padding: "18px 0" }}>
              No matching activity yet.
            </p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Origin</th>
                    <th>Target State</th>
                    <th>Vote Reason</th>
                    <th>Age</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredActivity.map((row) => (
                    <tr key={row.id}>
                      <td>Day {row.day_number}</td>
                      <td>
                        <strong>{row.origin_label}</strong>
                      </td>
                      <td>
                        <span className="feed-target">{row.target_name}</span>
                      </td>
                      <td className="admin-reason-cell">
                        {row.reason || (
                          <span className="muted-copy">—</span>
                        )}
                      </td>
                      <td>
                        {formatRelativeAge(
                          new Date(row.created_at).getTime(),
                          nowMs
                        )}
                      </td>
                      <td>
                        {row.reason ? (
                          <button
                            type="button"
                            className="admin-link-btn danger"
                            disabled={moderatingId === row.id}
                            onClick={() => handleClearReason(row.id)}
                          >
                            {moderatingId === row.id ? "..." : "Clear reason"}
                          </button>
                        ) : (
                          <span className="muted-copy">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="admin-card admin-danger-card">
          <div className="admin-card-head">
            <div>
              <h3 className="admin-card-title">
                Season Reset &amp; Fresh Start
              </h3>
              <p className="muted-copy">
                Clear votes, guesses, rounds/days, and streaks to restart cleanly
                from Day 1 starting today (UTC) with all 36 states &amp; UTs active.
              </p>
            </div>
          </div>

          <form className="admin-reset-form" onSubmit={handleResetSeason}>
            <label className="admin-checkbox-label">
              <input
                type="checkbox"
                checked={clearTrafficOnReset}
                onChange={(e) => setClearTrafficOnReset(e.target.checked)}
              />
              <span>
                Also clear visitor traffic &amp; daily visit analytics
              </span>
            </label>

            <div className="admin-reset-row">
              <input
                type="text"
                className="admin-input compact"
                value={resetConfirm}
                placeholder="Type RESET to confirm"
                aria-label="Type RESET to confirm clearing game data"
                onChange={(e) => setResetConfirm(e.target.value)}
              />
              <button
                type="submit"
                className="admin-link-btn danger"
                disabled={
                  resetting || resetConfirm.trim().toUpperCase() !== "RESET"
                }
              >
                {resetting ? "Clearing..." : "Clear data & start Day 1"}
              </button>
            </div>

            {resetStatus && (
              <p
                className={
                  resetStatus.kind === "ok" ? "admin-status-ok" : "card-error"
                }
              >
                {resetStatus.text}
              </p>
            )}
          </form>
        </section>
      </main>
    </div>
  );
}
