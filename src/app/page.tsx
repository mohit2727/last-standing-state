"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GuessModal } from "@/components/GuessModal";
import { HeaderBar } from "@/components/HeaderBar";
import { ReasonsDrawer } from "@/components/ReasonsDrawer";
import { RevealModal } from "@/components/RevealModal";
import { SearchCombobox } from "@/components/SearchCombobox";
import { SidebarPanel } from "@/components/SidebarPanel";
import { StateActionCard } from "@/components/StateActionCard";
import { StateMap } from "@/components/StateMap";
import {
  fetchGameState,
  fetchLiveFeed,
  submitGuess,
  submitVote,
} from "@/lib/api";
import {
  loadIndiaMapGeoJson,
  type IndiaStateCollection,
} from "@/lib/mapData";
import { INDIAN_STATES_CATALOG } from "@/lib/statesCatalog";
import {
  getDeviceId,
  getSeenRevealDay,
  getSessionId,
  getStoredTheme,
  setSeenRevealDay,
  setStoredTheme,
  type ThemeMode,
} from "@/lib/storage";
import { ensureTurnstileScript } from "@/lib/turnstile";
import type {
  FeedPayload,
  GameStatePayload,
  StateInfo,
} from "@/lib/types";

export default function HomePage() {
  const [deviceId, setDeviceId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [theme, setTheme] = useState<ThemeMode>("dark");

  const [geoJson, setGeoJson] = useState<IndiaStateCollection | null>(null);
  const [gameState, setGameState] = useState<GameStatePayload | null>(null);
  const [feed, setFeed] = useState<FeedPayload>({
    items: [],
    reasons: [],
    online: 1,
  });
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [cardSubmitting, setCardSubmitting] = useState<"vote" | "guess" | null>(
    null
  );
  const [cardError, setCardError] = useState<string | null>(null);

  const [guessModalOpen, setGuessModalOpen] = useState(false);
  const [guessModalSubmitting, setGuessModalSubmitting] = useState(false);
  const [guessModalError, setGuessModalError] = useState<string | null>(null);

  const [revealModalOpen, setRevealModalOpen] = useState(false);
  const [reasonsOpen, setReasonsOpen] = useState(false);
  const [lastSeenReasonId, setLastSeenReasonId] = useState(0);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const rolloverTriggeredRef = useRef<number>(0);

  useEffect(() => {
    setDeviceId(getDeviceId());
    setSessionId(getSessionId());
    setTheme(getStoredTheme());
    void ensureTurnstileScript().catch(() => undefined);

    loadIndiaMapGeoJson().then(setGeoJson).catch((err) => {
      console.error("Map load failed:", err);
    });
  }, []);

  const refreshState = useCallback(
    async (devId: string, trackVisit = false) => {
      if (!devId) return;
      try {
        const next = await fetchGameState(devId, trackVisit);
        setGameState(next);
        setLoadError(null);
        if (next.day === 1 && !next.last && getSeenRevealDay() > 0) {
          setSeenRevealDay(0);
        }
        if (next.last && next.last.day > getSeenRevealDay()) {
          setRevealModalOpen(true);
        }
      } catch (err) {
        setLoadError(
          err instanceof Error ? err.message : "Failed to load game state."
        );
      }
    },
    []
  );

  const refreshFeed = useCallback(
    async (sessId: string) => {
      if (!sessId) return;
      try {
        const next = await fetchLiveFeed(sessId);
        setFeed(next);
        if (reasonsOpen && next.reasons.length > 0) {
          setLastSeenReasonId(next.reasons[0].id);
        }
      } catch {
        // Ignore transient feed errors
      }
    },
    [reasonsOpen]
  );

  useEffect(() => {
    if (!deviceId || !sessionId) return;
    refreshState(deviceId, true);
    refreshFeed(sessionId);

    const feedTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshFeed(sessionId);
      }
    }, 5000);

    const stateTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshState(deviceId);
      }
    }, 15000);

    return () => {
      window.clearInterval(feedTimer);
      window.clearInterval(stateTimer);
    };
  }, [deviceId, sessionId, refreshState, refreshFeed]);

  // 1-second clock for countdown timer & rollover refresh
  useEffect(() => {
    const ticker = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (
        gameState &&
        gameState.game.status === "active" &&
        now >= gameState.ends &&
        rolloverTriggeredRef.current !== gameState.day &&
        deviceId
      ) {
        rolloverTriggeredRef.current = gameState.day;
        refreshState(deviceId);
      }
    }, 1000);

    return () => window.clearInterval(ticker);
  }, [gameState, deviceId, refreshState]);

  // Escape key closes active overlay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (guessModalOpen) {
        setGuessModalOpen(false);
      } else if (reasonsOpen) {
        setReasonsOpen(false);
      } else if (revealModalOpen) {
        if (gameState?.last) setSeenRevealDay(gameState.last.day);
        setRevealModalOpen(false);
      } else if (selectedCode) {
        setSelectedCode(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [guessModalOpen, reasonsOpen, revealModalOpen, selectedCode, gameState]);

  const displayStates = useMemo(
    () => gameState?.states ?? INDIAN_STATES_CATALOG,
    [gameState]
  );

  const statesByCode = useMemo(() => {
    const map = new Map<string, StateInfo>();
    for (const s of displayStates) {
      map.set(s.code, s);
    }
    return map;
  }, [displayStates]);

  const activeStates = useMemo(
    () => displayStates.filter((s) => s.isActive),
    [displayStates]
  );

  const selectedState = selectedCode
    ? statesByCode.get(selectedCode) || null
    : null;

  const unreadReasonsCount = useMemo(() => {
    if (reasonsOpen) return 0;
    return feed.reasons.filter((r) => r.id > lastSeenReasonId).length;
  }, [feed.reasons, lastSeenReasonId, reasonsOpen]);

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setStoredTheme(next);
  };

  const handleSelectState = (code: string) => {
    setSelectedCode(code);
    setCardError(null);
  };

  const handleVote = async (
    stateCode: string,
    reason: string,
    turnstileToken: string
  ) => {
    if (!deviceId) return;
    setCardSubmitting("vote");
    setCardError(null);
    try {
      await submitVote({ deviceId, stateCode, reason, turnstileToken });
      await Promise.all([refreshState(deviceId), refreshFeed(sessionId)]);
    } catch (err) {
      setCardError(
        err instanceof Error ? err.message : "Could not record your vote."
      );
    } finally {
      setCardSubmitting(null);
    }
  };

  const handleCardGuess = async (
    stateCode: string,
    turnstileToken: string
  ) => {
    if (!deviceId) return;
    setCardSubmitting("guess");
    setCardError(null);
    try {
      await submitGuess({ deviceId, stateCode, turnstileToken });
      await refreshState(deviceId);
    } catch (err) {
      setCardError(
        err instanceof Error ? err.message : "Could not lock your guess."
      );
    } finally {
      setCardSubmitting(null);
    }
  };

  const handleModalGuess = async (
    stateCode: string,
    turnstileToken: string
  ) => {
    if (!deviceId) return;
    setGuessModalSubmitting(true);
    setGuessModalError(null);
    try {
      await submitGuess({ deviceId, stateCode, turnstileToken });
      await refreshState(deviceId);
      setGuessModalOpen(false);
    } catch (err) {
      setGuessModalError(
        err instanceof Error ? err.message : "Could not lock your guess."
      );
    } finally {
      setGuessModalSubmitting(false);
    }
  };

  const winnerName =
    gameState?.game.winner && statesByCode.get(gameState.game.winner)?.name
      ? statesByCode.get(gameState.game.winner)!.name
      : gameState?.game.winner || null;

  return (
    <div className="app-shell">
      <HeaderBar
        day={gameState?.day ?? 1}
        activeCount={gameState?.activeCount ?? 36}
        totalVotes={gameState?.total ?? 0}
        endsMs={gameState?.ends ?? nowMs + 3600_000}
        nowMs={nowMs}
        onlineCount={feed.online}
        gameStatus={gameState?.game.status ?? "active"}
        winnerName={winnerName}
        hasGuessedToday={Boolean(gameState?.me.guess)}
        theme={theme}
        onOpenGuessModal={() => {
          setGuessModalError(null);
          setGuessModalOpen(true);
        }}
        onToggleTheme={handleToggleTheme}
      />

      {loadError && (
        <div
          style={{
            padding: "8px 20px",
            background: "var(--red)",
            color: "var(--red-ink)",
            fontSize: "0.85rem",
            fontWeight: 600,
          }}
        >
          {loadError}
        </div>
      )}

      <main className="main-grid">
        <div className="map-pane">
          <SearchCombobox
            states={displayStates}
            onSelectState={handleSelectState}
          />

          <StateMap
            geoJson={geoJson}
            statesByCode={statesByCode}
            voterOriginsByCode={gameState?.by ?? {}}
            selectedCode={selectedCode}
            myVote={gameState?.me.vote ?? null}
            myGuess={gameState?.me.guess ?? null}
            onSelectState={handleSelectState}
          />

          {selectedState && (
            <StateActionCard
              key={selectedState.code}
              state={selectedState}
              originDetail={gameState?.by[selectedState.code]}
              myVote={gameState?.me.vote ?? null}
              myGuess={gameState?.me.guess ?? null}
              gameFinished={gameState?.game.status === "finished"}
              theme={theme}
              submitting={cardSubmitting}
              error={cardError}
              onVote={handleVote}
              onGuess={handleCardGuess}
              onClose={() => {
                setSelectedCode(null);
                setCardError(null);
              }}
            />
          )}
        </div>

        <SidebarPanel
          statesByCode={statesByCode}
          myVote={gameState?.me.vote ?? null}
          myGuess={gameState?.me.guess ?? null}
          streak={gameState?.me.streak ?? 0}
          lastReveal={gameState?.last ?? null}
          lastGuess={gameState?.me.lastGuess ?? null}
          graveyard={gameState?.graveyard ?? []}
          liveItems={feed.items}
          nowMs={nowMs}
          onSelectState={handleSelectState}
        />
      </main>

      <a
        href="https://mohitacharya.pages.dev/"
        target="_blank"
        rel="noopener noreferrer"
        className="made-by-fab"
        aria-label="Made by Mohit Acharya — open personal portfolio in a new tab"
        title="Mohit Acharya · mohitacharya.pages.dev"
      >
        <span className="made-by-logo" aria-hidden="true">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
            <path
              d="M4 18V6l5.5 7L15 6v12"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="19.5" cy="16.5" r="2" fill="currentColor" />
          </svg>
        </span>
        <span className="made-by-text">Made by</span>
        <svg
          className="made-by-arrow"
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M7 17L17 7" />
          <path d="M8 7h9v9" />
        </svg>
      </a>

      <ReasonsDrawer
        open={reasonsOpen}
        reasons={feed.reasons}
        unreadCount={unreadReasonsCount}
        statesByCode={statesByCode}
        nowMs={nowMs}
        onOpen={() => {
          setReasonsOpen(true);
          if (feed.reasons.length > 0) {
            setLastSeenReasonId(feed.reasons[0].id);
          }
        }}
        onClose={() => setReasonsOpen(false)}
      />

      {gameState?.last && (
        <RevealModal
          open={revealModalOpen}
          reveal={gameState.last}
          geoJson={geoJson}
          statesByCode={statesByCode}
          lastGuess={gameState.me.lastGuess}
          gameStatus={gameState.game.status}
          winnerCode={gameState.game.winner}
          onClose={() => {
            if (gameState.last) {
              setSeenRevealDay(gameState.last.day);
            }
            setRevealModalOpen(false);
          }}
        />
      )}

      <GuessModal
        open={guessModalOpen}
        day={gameState?.day ?? 1}
        activeStates={activeStates}
        existingGuess={gameState?.me.guess ?? null}
        theme={theme}
        submitting={guessModalSubmitting}
        error={guessModalError}
        onSubmitGuess={handleModalGuess}
        onClose={() => {
          setGuessModalOpen(false);
          setGuessModalError(null);
        }}
      />
    </div>
  );
}
