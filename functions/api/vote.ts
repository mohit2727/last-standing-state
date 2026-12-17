import { getClientIp, hashIp, isValidUuid, jsonResponse } from "./_lib/crypto";
import {
  ensureActiveGameAndRound,
  invalidatePublicStateCache,
} from "./_lib/gameState";
import { resolveOriginGeo } from "./_lib/geo";
import { sanitizeAndModerateReason } from "./_lib/moderation";
import { createAdminClient } from "./_lib/supabase";
import { verifyTurnstile } from "./_lib/turnstile";
import type { Env } from "./_lib/types";

const MAX_VOTES_PER_IP_PER_DAY = 10;

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    let body: {
      device?: unknown;
      state?: unknown;
      reason?: unknown;
      ts?: unknown;
    };

    try {
      body = await context.request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body." }, 400);
    }

    if (!isValidUuid(body.device)) {
      return jsonResponse({ error: "Invalid device identifier." }, 400);
    }

    const stateCode =
      typeof body.state === "string" ? body.state.trim().toUpperCase() : "";
    if (!/^[A-Z]{2}$/.test(stateCode)) {
      return jsonResponse({ error: "Invalid state selection." }, 400);
    }

    const moderation = sanitizeAndModerateReason(body.reason);
    if (!moderation.ok) {
      return jsonResponse({ error: moderation.error }, 400);
    }

    const clientIp = getClientIp(context.request);
    const turnstile = await verifyTurnstile(
      context.env.TURNSTILE_SECRET_KEY,
      body.ts,
      clientIp
    );
    if (!turnstile.ok) {
      const codes = (turnstile.errorCodes || []).join(", ");
      return jsonResponse(
        {
          error: codes
            ? `Human verification failed (${codes}). Please try again.`
            : "Human verification failed. Please try again.",
        },
        403
      );
    }

    const supabase = createAdminClient(context.env);
    const game = await ensureActiveGameAndRound(supabase);

    if (game.status !== "active") {
      return jsonResponse({ error: "This season has finished." }, 409);
    }

    const { data: stateRow } = await supabase
      .from("states")
      .select("code, name, is_active")
      .eq("code", stateCode)
      .maybeSingle<{ code: string; name: string; is_active: boolean }>();

    if (!stateRow) {
      return jsonResponse({ error: "Unknown state." }, 404);
    }
    if (!stateRow.is_active) {
      return jsonResponse(
        { error: `${stateRow.name} has already been eliminated.` },
        409
      );
    }

    const ipHash = await hashIp(
      clientIp,
      context.env.IP_HASH_SALT || "last-standing-state-default-salt"
    );

    const { count: ipCount } = await supabase
      .from("votes")
      .select("id", { count: "exact", head: true })
      .eq("game_id", game.id)
      .eq("day_number", game.current_day)
      .eq("ip_hash", ipHash);

    if ((ipCount ?? 0) >= MAX_VOTES_PER_IP_PER_DAY) {
      return jsonResponse(
        { error: "Daily network vote limit reached. Try again tomorrow UTC." },
        429
      );
    }

    const origin = resolveOriginGeo(context.request);

    const { error: insertErr } = await supabase.from("votes").insert({
      game_id: game.id,
      day_number: game.current_day,
      device_id: body.device,
      ip_hash: ipHash,
      target_state_code: stateRow.code,
      origin_country: origin.country,
      origin_region: origin.region,
      origin_label: origin.label,
      reason: moderation.value,
    });

    if (insertErr) {
      if (insertErr.code === "23505") {
        return jsonResponse(
          { error: "You have already cast your secret vote today." },
          409
        );
      }
      console.error("Vote insert error:", insertErr);
      return jsonResponse({ error: "Could not save your vote." }, 500);
    }

    context.waitUntil(invalidatePublicStateCache());

    return jsonResponse({
      ok: true,
      day: game.current_day,
      state: stateRow.code,
      name: stateRow.name,
    });
  } catch (err) {
    console.error("POST /api/vote error:", err);
    return jsonResponse({ error: "Internal server error." }, 500);
  }
};
