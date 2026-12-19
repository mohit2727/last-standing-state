import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleAdminReset } from "../functions/api/_lib/adminReset";
import type { Env } from "../functions/api/_lib/types";

function makeRequest(body: string, authHeader?: string): Request {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (authHeader) {
    headers.Authorization = authHeader;
  }
  return new Request("https://laststandingstate.pages.dev/api/admin/reset", {
    method: "POST",
    headers,
    body,
  });
}

const TEST_ENV: Env = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "service-role",
  TURNSTILE_SECRET_KEY: "turnstile",
  IP_HASH_SALT: "salt",
  ADMIN_TOKEN: "super-secret-token",
};

describe("POST /api/admin/reset handler", () => {
  const rpcMock = vi.fn();
  const invalidateMock = vi.fn();

  beforeEach(() => {
    rpcMock.mockReset();
    invalidateMock.mockReset();
    invalidateMock.mockResolvedValue(undefined);
  });

  it("rejects unauthorized requests with 401", async () => {
    const res = await handleAdminReset(
      makeRequest(JSON.stringify({ confirm: "RESET" }), "Bearer wrong-token"),
      TEST_ENV,
      {
        createClient: () => ({ rpc: rpcMock }),
        invalidateCaches: invalidateMock,
      }
    );
    expect(res.status).toBe(401);
    expect(rpcMock).not.toHaveBeenCalled();
    expect(invalidateMock).not.toHaveBeenCalled();
  });

  it("requires explicit RESET confirmation", async () => {
    const res = await handleAdminReset(
      makeRequest(JSON.stringify({ confirm: "NOPE" }), "Bearer super-secret-token"),
      TEST_ENV,
      {
        createClient: () => ({ rpc: rpcMock }),
        invalidateCaches: invalidateMock,
      }
    );
    expect(res.status).toBe(400);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("rejects non-boolean clearTraffic parameter", async () => {
    const res = await handleAdminReset(
      makeRequest(
        JSON.stringify({ confirm: "RESET", clearTraffic: "yes" }),
        "Bearer super-secret-token"
      ),
      TEST_ENV,
      {
        createClient: () => ({ rpc: rpcMock }),
        invalidateCaches: invalidateMock,
      }
    );
    expect(res.status).toBe(400);
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("calls reset_game_season RPC and invalidates caches when confirmed", async () => {
    rpcMock.mockResolvedValue({
      data: {
        ok: true,
        current_day: 1,
        starts_on: "2026-12-19",
        votes_cleared: 3,
        guesses_cleared: 1,
        rounds_cleared: 4,
        streaks_cleared: 0,
        states_restored: 0,
        visitors_cleared: 13,
        traffic_cleared: 2,
      },
      error: null,
    });

    const res = await handleAdminReset(
      makeRequest(
        JSON.stringify({ confirm: "RESET", clearTraffic: false }),
        "Bearer super-secret-token"
      ),
      TEST_ENV,
      {
        createClient: () => ({ rpc: rpcMock }),
        invalidateCaches: invalidateMock,
      }
    );
    expect(res.status).toBe(200);
    expect(rpcMock).toHaveBeenCalledWith("reset_game_season", {
      p_clear_traffic: false,
    });
    expect(invalidateMock).toHaveBeenCalledTimes(1);
    const json = (await res.json()) as { ok: boolean; current_day: number };
    expect(json.ok).toBe(true);
    expect(json.current_day).toBe(1);
  });
});
