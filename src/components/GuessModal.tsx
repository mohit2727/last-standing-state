"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { TurnstileSlot } from "@/components/TurnstileSlot";
import type { ThemeMode } from "@/lib/storage";
import type { StateInfo } from "@/lib/types";

interface GuessModalProps {
  open: boolean;
  day: number;
  activeStates: StateInfo[];
  existingGuess: string | null;
  theme: ThemeMode;
  submitting: boolean;
  error: string | null;
  onSubmitGuess: (stateCode: string, turnstileToken: string) => Promise<void>;
  onClose: () => void;
}

export function GuessModal({
  open,
  day,
  activeStates,
  existingGuess,
  theme,
  submitting,
  error,
  onSubmitGuess,
  onClose,
}: GuessModalProps) {
  const [query, setQuery] = useState("");
  const [pickedCode, setPickedCode] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [widgetError, setWidgetError] = useState<string | null>(null);
  const [waitingVerification, setWaitingVerification] = useState(false);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [executeTrigger, setExecuteTrigger] = useState(0);
  const pendingCodeRef = useRef<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeStates;
    return activeStates.filter(
      (s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase() === q
    );
  }, [activeStates, query]);

  const submitWithToken = async (code: string, humanToken: string) => {
    setWaitingVerification(false);
    try {
      await onSubmitGuess(code, humanToken);
    } finally {
      setResetTrigger((n) => n + 1);
    }
  };

  useEffect(() => {
    if (token && pendingCodeRef.current) {
      const code = pendingCodeRef.current;
      pendingCodeRef.current = null;
      void submitWithToken(code, token);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // The widget unmounts on close, so drop any check that was in progress.
  useEffect(() => {
    if (open) return;
    pendingCodeRef.current = null;
    setToken(null);
    setWidgetError(null);
    setWaitingVerification(false);
  }, [open]);

  if (!open) return null;

  const pickedState = pickedCode
    ? activeStates.find((s) => s.code === pickedCode) || null
    : null;

  const existingStateName = existingGuess
    ? activeStates.find((s) => s.code === existingGuess)?.name || existingGuess
    : null;

  const displayError = error || widgetError;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guess-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Close guess modal"
        >
          ×
        </button>

        <p className="muted-copy" style={{ textAlign: "center" }}>
          Day {day} · one guess a day
        </p>

        <h2 id="guess-modal-title" className="modal-heading">
          Next, the country kicks out
        </h2>

        {existingGuess ? (
          <div style={{ marginTop: 18, textAlign: "center" }}>
            <p className="muted-copy">
              Your prediction for day {day} is locked on{" "}
              <strong style={{ color: "var(--acc)" }}>
                {existingStateName}
              </strong>
              . Check back at 00:00 UTC for the reveal!
            </p>
            <button
              type="button"
              className="modal-primary-btn lime"
              onClick={onClose}
            >
              Back to map
            </button>
          </div>
        ) : (
          <>
            <input
              type="text"
              className="guess-input"
              value={query}
              placeholder="Pick a state..."
              aria-label="Search surviving states for your guess"
              autoFocus
              onChange={(e) => {
                setQuery(e.target.value);
                setPickedCode(null);
              }}
            />

            <div className="guess-options" role="listbox">
              {filtered.length === 0 ? (
                <div className="guess-option" style={{ color: "var(--mute)" }}>
                  No surviving state matches
                </div>
              ) : (
                filtered.map((s) => (
                  <button
                    key={s.code}
                    type="button"
                    role="option"
                    aria-selected={pickedCode === s.code}
                    className={`guess-option ${
                      pickedCode === s.code ? "selected" : ""
                    }`}
                    onClick={() => {
                      setPickedCode(s.code);
                      setQuery(s.name);
                    }}
                  >
                    {s.name}
                  </button>
                ))
              )}
            </div>

            <p
              className="muted-copy"
              style={{ textAlign: "center", marginTop: 12 }}
            >
              Not your vote: guess what everyone else will pick.
            </p>

            <TurnstileSlot
              theme={theme}
              resetTrigger={resetTrigger}
              executeTrigger={executeTrigger}
              onToken={setToken}
              onError={(msg) => {
                setWidgetError(msg);
                if (msg) {
                  setWaitingVerification(false);
                  pendingCodeRef.current = null;
                }
              }}
            />

            {waitingVerification && !displayError && (
              <p className="card-status" style={{ textAlign: "center" }}>
                Verifying...
              </p>
            )}

            {displayError && (
              <p className="card-error" style={{ textAlign: "center" }}>
                {displayError}
              </p>
            )}

            <button
              type="button"
              className="modal-primary-btn lime"
              disabled={!pickedState || submitting || waitingVerification}
              onClick={() => {
                if (!pickedState) return;
                if (token) {
                  void submitWithToken(pickedState.code, token);
                } else {
                  if (widgetError) {
                    setWidgetError(null);
                    setResetTrigger((n) => n + 1);
                  }
                  pendingCodeRef.current = pickedState.code;
                  setWaitingVerification(true);
                  setExecuteTrigger((n) => n + 1);
                }
              }}
            >
              {submitting || waitingVerification
                ? "Verifying..."
                : pickedState
                  ? `Lock ${pickedState.name}`
                  : "Lock my guess"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
