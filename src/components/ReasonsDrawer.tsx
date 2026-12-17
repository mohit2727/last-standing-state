"use client";

import { useEffect, useRef } from "react";
import { formatRelativeAge } from "@/lib/format";
import type { StateInfo, VoteReasonItem } from "@/lib/types";

interface ReasonsDrawerProps {
  open: boolean;
  reasons: VoteReasonItem[];
  unreadCount: number;
  statesByCode: Map<string, StateInfo>;
  nowMs: number;
  onOpen: () => void;
  onClose: () => void;
}

export function ReasonsDrawer({
  open,
  reasons,
  unreadCount,
  statesByCode,
  nowMs,
  onOpen,
  onClose,
}: ReasonsDrawerProps) {
  const pillRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      closeRef.current?.focus();
    }
  }, [open]);

  const handleClose = () => {
    onClose();
    window.requestAnimationFrame(() => {
      pillRef.current?.focus();
    });
  };

  return (
    <>
      <button
        ref={pillRef}
        type="button"
        className="why-pill"
        onClick={onOpen}
        aria-expanded={open}
        aria-controls="why-reasons-drawer"
      >
        <span>Why people voted</span>
        {unreadCount > 0 && (
          <span className="why-badge">
            {unreadCount > 50 ? "50+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          id="why-reasons-drawer"
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="why-drawer-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <aside className="drawer-panel">
            <div className="drawer-head">
              <div>
                <h2 id="why-drawer-title" className="drawer-title">
                  Why people voted
                </h2>
                <p className="muted-copy">Reasons people left with their vote.</p>
              </div>
              <button
                ref={closeRef}
                type="button"
                className="modal-close"
                style={{ position: "static" }}
                onClick={handleClose}
                aria-label="Close reasons drawer"
              >
                ×
              </button>
            </div>

            <div className="drawer-body">
              {reasons.length === 0 ? (
                <p className="muted-copy" style={{ paddingTop: 16 }}>
                  No vote reasons submitted yet today. Add one when casting your
                  vote!
                </p>
              ) : (
                reasons.map((r) => {
                  const targetName = statesByCode.get(r.to)?.name || r.to;
                  return (
                    <div key={r.id} className="reason-row">
                      <div className="reason-meta">
                        <span>
                          someone from <strong>{r.from}</strong> voted out{" "}
                          <span className="feed-target">{targetName}</span>
                        </span>
                        <span className="feed-age">
                          {formatRelativeAge(r.at, nowMs)}
                        </span>
                      </div>
                      <p className="reason-text">{r.text}</p>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
