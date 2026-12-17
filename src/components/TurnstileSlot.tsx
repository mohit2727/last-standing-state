"use client";

import { useEffect, useRef } from "react";
import { ensureTurnstileScript, TURNSTILE_SITEKEY } from "@/lib/turnstile";
import type { ThemeMode } from "@/lib/storage";

interface TurnstileSlotProps {
  theme: ThemeMode;
  resetTrigger: number;
  onToken: (token: string | null) => void;
  onError: (message: string | null) => void;
}

export function TurnstileSlot({
  theme,
  resetTrigger,
  onToken,
  onError,
}: TurnstileSlotProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const onErrorRef = useRef(onError);

  onTokenRef.current = onToken;
  onErrorRef.current = onError;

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
          appearance: "always",
          execution: "render",
          theme,
          callback: (token: string) => {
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
            onTokenRef.current(null);
            onErrorRef.current(
              "Verification timed out. Please complete the check above."
            );
            if (widgetIdRef.current !== null && window.turnstile) {
              window.turnstile.reset(widgetIdRef.current);
            }
          },
          "error-callback": (code?: string) => {
            onTokenRef.current(null);
            onErrorRef.current(
              `Verification widget error (${code || "blocked"}). Check if tracking protection or an extension is blocking Cloudflare.`
            );
          },
        });

        widgetIdRef.current = id;
      })
      .catch((err) => {
        if (!cancelled) {
          onErrorRef.current(
            err instanceof Error
              ? err.message
              : "Could not load verification widget."
          );
        }
      });

    return () => {
      cancelled = true;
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
    if (resetTrigger === 0) return;
    onTokenRef.current(null);
    if (widgetIdRef.current !== null && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
    }
  }, [resetTrigger]);

  return <div ref={hostRef} className="turnstile-slot" />;
}
