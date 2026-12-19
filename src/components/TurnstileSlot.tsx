"use client";

import { useEffect, useRef } from "react";
import { ensureTurnstileScript, TURNSTILE_SITEKEY } from "@/lib/turnstile";
import type { ThemeMode } from "@/lib/storage";

interface TurnstileSlotProps {
  theme: ThemeMode;
  resetTrigger: number;
  /** Increment to run the human check. Nothing runs until then. */
  executeTrigger: number;
  onToken: (token: string | null) => void;
  onError: (message: string | null) => void;
}

export function TurnstileSlot({
  theme,
  resetTrigger,
  executeTrigger,
  onToken,
  onError,
}: TurnstileSlotProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const onErrorRef = useRef(onError);
  const handledResetRef = useRef(resetTrigger);
  const handledExecuteRef = useRef(executeTrigger);
  const checkRequestedRef = useRef(false);
  const executeTimerRef = useRef<number | null>(null);

  onTokenRef.current = onToken;
  onErrorRef.current = onError;

  const scheduleExecute = (delayMs: number) => {
    if (executeTimerRef.current !== null) {
      window.clearTimeout(executeTimerRef.current);
      executeTimerRef.current = null;
    }
    if (delayMs <= 0) {
      if (widgetIdRef.current !== null && window.turnstile) {
        window.turnstile.execute(widgetIdRef.current);
      }
      return;
    }
    executeTimerRef.current = window.setTimeout(() => {
      executeTimerRef.current = null;
      if (
        checkRequestedRef.current &&
        widgetIdRef.current !== null &&
        window.turnstile
      ) {
        window.turnstile.execute(widgetIdRef.current);
      }
    }, delayMs);
  };

  useEffect(() => {
    let cancelled = false;
    const container = hostRef.current;
    if (!container) return;

    ensureTurnstileScript()
      .then(() => {
        if (cancelled || !hostRef.current || !window.turnstile) return;
        hostRef.current.innerHTML = "";

        const id = window.turnstile.render(hostRef.current, {
          sitekey: TURNSTILE_SITEKEY,
          appearance: "interaction-only",
          execution: "execute",
          theme,
          callback: (token: string) => {
            checkRequestedRef.current = false;
            onErrorRef.current(null);
            onTokenRef.current(token);
          },
          "expired-callback": () => {
            onTokenRef.current(null);
            if (widgetIdRef.current !== null && window.turnstile) {
              window.turnstile.reset(widgetIdRef.current);
            }
          },
          "timeout-callback": () => {
            checkRequestedRef.current = false;
            onTokenRef.current(null);
            onErrorRef.current(
              "Verification timed out. Please complete the check above."
            );
            if (widgetIdRef.current !== null && window.turnstile) {
              window.turnstile.reset(widgetIdRef.current);
            }
          },
          "error-callback": (code?: string) => {
            checkRequestedRef.current = false;
            onTokenRef.current(null);
            onErrorRef.current(
              `Verification widget error (${code || "blocked"}). Disable ad/script blockers or remote debugging and retry.`
            );
          },
        });

        widgetIdRef.current = id;
        if (checkRequestedRef.current) {
          scheduleExecute(80);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          checkRequestedRef.current = false;
          onErrorRef.current(
            err instanceof Error
              ? err.message
              : "Could not load verification widget."
          );
        }
      });

    return () => {
      cancelled = true;
      if (executeTimerRef.current !== null) {
        window.clearTimeout(executeTimerRef.current);
        executeTimerRef.current = null;
      }
      if (widgetIdRef.current !== null && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup errors
        }
        widgetIdRef.current = null;
      }
    };
  }, [theme]);

  useEffect(() => {
    const didReset = handledResetRef.current !== resetTrigger;
    const didExecute = handledExecuteRef.current !== executeTrigger;
    handledResetRef.current = resetTrigger;
    handledExecuteRef.current = executeTrigger;

    if (!didReset && !didExecute) return;

    if (didReset) {
      onTokenRef.current(null);
      if (widgetIdRef.current !== null && window.turnstile) {
        window.turnstile.reset(widgetIdRef.current);
      }
    }

    if (didExecute) {
      checkRequestedRef.current = true;
      if (widgetIdRef.current !== null && window.turnstile) {
        // Delay execute slightly when paired with reset() so the iframe finishes resetting
        scheduleExecute(didReset ? 180 : 0);
      }
    }
  }, [resetTrigger, executeTrigger]);

  return <div ref={hostRef} className="turnstile-slot" />;
}
