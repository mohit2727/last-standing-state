"use client";

import { useEffect, useRef, useState } from "react";
import { TurnstileSlot } from "@/components/TurnstileSlot";
import type { ThemeMode } from "@/lib/storage";
import type { StateInfo, VoterOriginDetail } from "@/lib/types";

interface StateActionCardProps {
  state: StateInfo;
  originDetail?: VoterOriginDetail;
  myVote: string | null;
  myGuess: string | null;
  gameFinished: boolean;
  theme: ThemeMode;
  submitting: "vote" | "guess" | null;
  error: string | null;
  onVote: (stateCode: string, reason: string, turnstileToken: string) => Promise<void>;
  onGuess: (stateCode: string, turnstileToken: string) => Promise<void>;
  onClose: () => void;
}

type PendingAction =
  | { kind: "vote"; stateCode: string; reason: string }
  | { kind: "guess"; stateCode: string };

export function StateActionCard({
  state,
  originDetail,
  myVote,
  myGuess,
  gameFinished,
  theme,
  submitting,
  error,
  onVote,
  onGuess,
  onClose,
}: StateActionCardProps) {
  const [reason, setReason] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [widgetError, setWidgetError] = useState<string | null>(null);
  const [waitingVerification, setWaitingVerification] = useState(false);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [executeTrigger, setExecuteTrigger] = useState(0);
  const pendingRef = useRef<PendingAction | null>(null);

  const canVote = state.isActive && !gameFinished && myVote === null;
  const canGuess = state.isActive && !gameFinished && myGuess === null;
  const needsVerification = canVote || canGuess;

  const isMyVote = myVote === state.code;
  const isMyGuess = myGuess === state.code;

  const runAction = async (action: PendingAction, humanToken: string) => {
    setWaitingVerification(false);
    try {
      if (action.kind === "vote") {
        await onVote(action.stateCode, action.reason, humanToken);
      } else {
        await onGuess(action.stateCode, humanToken);
      }
    } finally {
      setResetTrigger((n) => n + 1);
    }
  };

  useEffect(() => {
    if (token && pendingRef.current) {
      const action = pendingRef.current;
      pendingRef.current = null;
      void runAction(action, token);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const requestVerification = () => {
    if (waitingVerification) return;
    setWaitingVerification(true);
    setExecuteTrigger((n) => n + 1);
  };

  const handleVoteClick = () => {
    if (!canVote || submitting !== null) return;
    if (token) {
      void runAction(
        { kind: "vote", stateCode: state.code, reason },
        token
      );
      return;
    }
    if (widgetError) {
      setWidgetError(null);
      setResetTrigger((n) => n + 1);
    }
    pendingRef.current = { kind: "vote", stateCode: state.code, reason };
    requestVerification();
  };

  const handleGuessClick = () => {
    if (!canGuess || submitting !== null) return;
    if (token) {
      void runAction({ kind: "guess", stateCode: state.code }, token);
      return;
    }
    if (widgetError) {
      setWidgetError(null);
      setResetTrigger((n) => n + 1);
    }
    pendingRef.current = { kind: "guess", stateCode: state.code };
    requestVerification();
  };

  const displayError = error || widgetError;

  return (
    <div className="state-card" role="region" aria-label={state.name}>
      <div className="state-card-head">
        <div>
          <h2 className="state-card-name">{state.name}</h2>
          <span className="state-card-kind">
            {state.kind === "ut" ? "Union Territory" : "State"} · {state.code}
          </span>
        </div>
        <button
          type="button"
          className="card-close"
          onClick={onClose}
          aria-label={`Close ${state.name} card`}
        >
          ×
        </button>
      </div>

      <p className="state-card-desc">
        {state.isActive
          ? "Still standing. Nobody knows how many votes it has until the reveal."
          : `Eliminated on day ${state.eliminatedDay}.`}
      </p>

      {originDetail && (
        <div className="breakdown-box">
          <div className="breakdown-top">
            <span>
              {state.isActive
                ? `Day ${originDetail.day}: in the top 5`
                : `Voted out on day ${originDetail.day}`}
            </span>
            <span className="breakdown-votes">
              {originDetail.votes.toLocaleString("en-IN")} votes
            </span>
          </div>
          {originDetail.from.length > 0 && (
            <>
              <div className="breakdown-sub">
                Top regions that voted against it
              </div>
              {originDetail.from.slice(0, 5).map((item, idx) => (
                <div key={item.label} className="breakdown-row">
                  <span>
                    {idx + 1}. {item.label}
                  </span>
                  <strong>{item.votes.toLocaleString("en-IN")}</strong>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {canVote && (
        <div className="reason-field-wrap">
          <input
            type="text"
            className="reason-input"
            value={reason}
            maxLength={140}
            placeholder="Why? Optional reason shown live..."
            aria-label="Optional reason for voting out this state"
            onChange={(e) => setReason(e.target.value)}
            disabled={submitting !== null}
          />
          <div className="reason-counter">
            <span>Optional public reason</span>
            <span>{reason.length}/140</span>
          </div>
        </div>
      )}

      {needsVerification && (
        <TurnstileSlot
          theme={theme === "dark" ? "light" : "dark"}
          resetTrigger={resetTrigger}
          executeTrigger={executeTrigger}
          onToken={setToken}
          onError={(msg) => {
            setWidgetError(msg);
            if (msg) {
              setWaitingVerification(false);
              pendingRef.current = null;
            }
          }}
        />
      )}

      {waitingVerification && !displayError && (
        <p className="card-status">
          Verifying...
        </p>
      )}

      {displayError && <p className="card-error">{displayError}</p>}

      <div className="card-actions">
        <button
          type="button"
          className="btn-vote"
          disabled={!canVote || submitting !== null}
          onClick={handleVoteClick}
        >
          {!state.isActive
            ? "Already out"
            : submitting === "vote" || (waitingVerification && pendingRef.current?.kind === "vote")
              ? "Verifying..."
              : isMyVote
                ? "Voted today ✓"
                : myVote !== null
                  ? "Vote used"
                  : "Vote it out"}
        </button>

        <button
          type="button"
          className="btn-guess"
          disabled={!canGuess || submitting !== null}
          onClick={handleGuessClick}
        >
          {!state.isActive
            ? "Already out"
            : submitting === "guess" || (waitingVerification && pendingRef.current?.kind === "guess")
              ? "Locking..."
              : isMyGuess
                ? "Your guess ✓"
                : myGuess !== null
                  ? "Guess locked"
                  : "Guess it goes"}
        </button>
      </div>
    </div>
  );
}
