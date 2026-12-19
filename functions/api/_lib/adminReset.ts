import { requireAdminAuth } from "./adminAuth";
import { jsonResponse } from "./crypto";
import type { Env } from "./types";

interface ResetRequestBody {
  confirm?: unknown;
  clearTraffic?: unknown;
}

export interface ResetRpcClient {
  rpc: (
    fn: string,
    args: { p_clear_traffic: boolean }
  ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
}

export interface AdminResetDeps {
  createClient: (env: Env) => ResetRpcClient;
  invalidateCaches: () => Promise<void>;
}

/** Handles authenticated admin season reset requests after confirming `"RESET"`. */
export async function handleAdminReset(
  request: Request,
  env: Env,
  deps: AdminResetDeps
): Promise<Response> {
  const authErr = await requireAdminAuth(request, env);
  if (authErr) return authErr;

  try {
    let body: ResetRequestBody = {};
    const rawText = await request.text();
    if (rawText.trim().length > 0) {
      try {
        body = JSON.parse(rawText) as ResetRequestBody;
      } catch {
        return jsonResponse({ error: "Invalid JSON body." }, 400);
      }
    }

    if (body.confirm !== "RESET") {
      return jsonResponse(
        { error: 'Confirmation required. Pass { "confirm": "RESET" }.' },
        400
      );
    }

    if (
      body.clearTraffic !== undefined &&
      typeof body.clearTraffic !== "boolean"
    ) {
      return jsonResponse(
        { error: "clearTraffic must be a boolean when provided." },
        400
      );
    }

    const clearTraffic = body.clearTraffic ?? true;
    const supabase = deps.createClient(env);
    const { data, error } = await supabase.rpc("reset_game_season", {
      p_clear_traffic: clearTraffic,
    });

    if (error) {
      console.error("reset_game_season RPC error:", error);
      return jsonResponse({ error: "Failed to reset season data." }, 500);
    }

    await deps.invalidateCaches();
    return jsonResponse(data);
  } catch (err) {
    console.error("POST /api/admin/reset error:", err);
    return jsonResponse({ error: "Internal server error." }, 500);
  }
}
