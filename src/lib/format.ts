export function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hrs = Math.floor(diff / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  const secs = diff % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
}

export function formatRelativeAge(timestampMs: number, nowMs: number): string {
  const sec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (sec < 10) return "now";
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  return `${hr}h`;
}

export function formatCompactNumber(n: number): string {
  if (n >= 1000) {
    const val = n / 1000;
    return val >= 10 ? `${Math.round(val)}k` : `${val.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return n.toLocaleString("en-IN");
}
