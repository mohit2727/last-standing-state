import type { FeedPayload, GameStatePayload } from "./types";

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`Unexpected response (${res.status})`);
    }
  }
  if (!res.ok) {
    const message =
      typeof (data as { error?: unknown })?.error === "string"
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchGameState(
  deviceId: string,
  trackVisit = false
): Promise<GameStatePayload> {
  const params = new URLSearchParams();
  if (deviceId) params.set("d", deviceId);
  if (trackVisit) params.set("v", "1");
  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`/api/state${qs}`, {
    method: "GET",
    cache: "no-store",
  });
  return parseJsonOrThrow<GameStatePayload>(res);
}

export async function fetchLiveFeed(sessionId: string): Promise<FeedPayload> {
  const qs = sessionId ? `?u=${encodeURIComponent(sessionId)}` : "";
  const res = await fetch(`/api/feed${qs}`, {
    method: "GET",
    cache: "no-store",
  });
  return parseJsonOrThrow<FeedPayload>(res);
}

export async function submitVote(params: {
  deviceId: string;
  stateCode: string;
  reason?: string;
  turnstileToken: string;
}): Promise<{ ok: true; day: number; state: string; name: string }> {
  const res = await fetch("/api/vote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      device: params.deviceId,
      state: params.stateCode,
      reason: params.reason?.trim() || undefined,
      ts: params.turnstileToken,
    }),
  });
  return parseJsonOrThrow(res);
}

export async function submitGuess(params: {
  deviceId: string;
  stateCode: string;
  turnstileToken: string;
}): Promise<{ ok: true; day: number; state: string; name: string }> {
  const res = await fetch("/api/guess", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      device: params.deviceId,
      state: params.stateCode,
      ts: params.turnstileToken,
    }),
  });
  return parseJsonOrThrow(res);
}
