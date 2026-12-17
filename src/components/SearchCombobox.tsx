"use client";

import { useMemo, useRef, useState } from "react";
import type { StateInfo } from "@/lib/types";

interface SearchComboboxProps {
  states: StateInfo[];
  onSelectState: (code: string) => void;
}

export function SearchCombobox({ states, onSelectState }: SearchComboboxProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return states
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.code.toLowerCase() === q
      )
      .slice(0, 10);
  }, [query, states]);

  const choose = (code: string) => {
    onSelectState(code);
    setQuery("");
    setOpen(false);
    setActiveIndex(0);
    inputRef.current?.blur();
  };

  return (
    <div className="search-wrap">
      <div className="search-input-box">
        <span aria-hidden="true">🔍</span>
        <input
          ref={inputRef}
          type="text"
          className="search-input"
          value={query}
          placeholder="Find a state or UT"
          aria-label="Find a state or union territory on the map"
          aria-expanded={open && matches.length > 0}
          role="combobox"
          aria-controls="state-search-listbox"
          aria-autocomplete="list"
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 140);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={(e) => {
            if (!matches.length) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIndex((prev) => (prev + 1) % matches.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIndex(
                (prev) => (prev - 1 + matches.length) % matches.length
              );
            } else if (e.key === "Enter") {
              e.preventDefault();
              const target = matches[activeIndex] || matches[0];
              if (target) choose(target.code);
            } else if (e.key === "Escape") {
              setOpen(false);
              setQuery("");
            }
          }}
        />
        {query && (
          <button
            type="button"
            className="search-clear"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              setOpen(false);
              inputRef.current?.focus();
            }}
          >
            ×
          </button>
        )}
      </div>

      {open && query.trim().length > 0 && (
        <div
          id="state-search-listbox"
          className="search-dropdown"
          role="listbox"
        >
          {matches.length === 0 ? (
            <div className="search-option" role="option" aria-selected={false}>
              <span className="search-option-meta">No matching state or UT</span>
            </div>
          ) : (
            matches.map((s, idx) => (
              <button
                key={s.code}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className={`search-option ${idx === activeIndex ? "active" : ""}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(s.code);
                }}
              >
                <span
                  className={`search-option-name ${!s.isActive ? "dead" : ""}`}
                >
                  {s.name}
                </span>
                <span className="search-option-meta">
                  {s.isActive
                    ? s.kind === "ut"
                      ? "Union Territory"
                      : "State"
                    : `out on day ${s.eliminatedDay}`}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
