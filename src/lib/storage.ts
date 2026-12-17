const KEY_DEVICE = "lss_dev";
const KEY_SESSION = "lss_sess";
const KEY_SEEN_REVEAL = "lss_seen_day";
const KEY_THEME = "lss_theme";

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getDeviceId(): string {
  if (typeof window === "undefined") return "";
  try {
    let id = window.localStorage.getItem(KEY_DEVICE);
    if (!id) {
      id = makeUuid();
      window.localStorage.setItem(KEY_DEVICE, id);
    }
    return id;
  } catch {
    return makeUuid();
  }
}

export function getSessionId(): string {
  if (typeof window === "undefined") return "";
  try {
    let id = window.sessionStorage.getItem(KEY_SESSION);
    if (!id) {
      id = makeUuid();
      window.sessionStorage.setItem(KEY_SESSION, id);
    }
    return id;
  } catch {
    return makeUuid();
  }
}

export function getSeenRevealDay(): number {
  if (typeof window === "undefined") return 0;
  try {
    return Number(window.localStorage.getItem(KEY_SEEN_REVEAL) || "0");
  } catch {
    return 0;
  }
}

export function setSeenRevealDay(day: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY_SEEN_REVEAL, String(day));
  } catch {
    // ignore storage errors
  }
}

export type ThemeMode = "dark" | "light";

export function getStoredTheme(): ThemeMode {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function setStoredTheme(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  if (theme === "light") {
    document.documentElement.dataset.theme = "light";
  } else {
    delete document.documentElement.dataset.theme;
  }
  try {
    window.localStorage.setItem(KEY_THEME, theme);
  } catch {
    // ignore storage errors
  }
}
