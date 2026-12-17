import { isValidUuid, jsonResponse } from "./_lib/crypto";
import { createAdminClient } from "./_lib/supabase";
import type { Env } from "./_lib/types";

const FEED_CACHE_URL = "https://lss-internal.cache/api/public-feed-v1";

interface FeedPayload {
  items: Array<{
    id: number;
    at: number;
    from: string;
    to: string;
  }>;
  reasons: Array<{
    id: number;
    at: number;
    from: string;
    to: string;
    text: string;
  }>;
  online: number;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  try {
    const supabase = createAdminClient(context.env);
    const url = new URL(context.request.url);
    const sessionParam = url.searchParams.get("u");

    // Record presence ping in the background without blocking feed delivery
    if (isValidUuid(sessionParam)) {
      context.waitUntil(
        Promise.resolve(
          supabase
            .from("presence_pings")
            .upsert(
              {
                session_id: sessionParam,
                last_seen_at: new Date().toISOString(),
              },
              { onConflict: "session_id" }
            )
        ).then(() => undefined, () => undefined)
      );
    }

    try {
      const cache = caches.default;
      const cached = await cache.match(FEED_CACHE_URL);
      if (cached) {
        const cachedData = (await cached.json()) as FeedPayload;
        return jsonResponse(cachedData);
      }
    } catch {
      // Cache miss or unsupported
    }

    const { data: game } = await supabase
      .from("games")
      .select("id, current_day")
      .eq("slug", "season-1")
      .single<{ id: number; current_day: number }>();

    if (!game) {
      return jsonResponse({ items: [], reasons: [], online: 1 });
    }

    const twoMinutesAgo = new Date(Date.now() - 120_000).toISOString();

    const [itemsRes, reasonsRes, onlineRes] = await Promise.all([
      supabase
        .from("votes")
        .select("id, created_at, origin_label, target_state_code")
        .eq("game_id", game.id)
        .eq("day_number", game.current_day)
        .order("id", { ascending: false })
        .limit(35),
      supabase
        .from("votes")
        .select("id, created_at, origin_label, target_state_code, reason")
        .eq("game_id", game.id)
        .eq("day_number", game.current_day)
        .not("reason", "is", null)
        .order("id", { ascending: false })
        .limit(40),
      supabase
        .from("presence_pings")
        .select("session_id", { count: "exact", head: true })
        .gte("last_seen_at", twoMinutesAgo),
    ]);

    const items = (itemsRes.data || []).map((row) => ({
      id: row.id as number,
      at: new Date(row.created_at as string).getTime(),
      from: row.origin_label as string,
      to: row.target_state_code as string,
    }));

    const reasons = (reasonsRes.data || [])
      .filter((row) => typeof row.reason === "string" && row.reason.length > 0)
      .map((row) => ({
        id: row.id as number,
        at: new Date(row.created_at as string).getTime(),
        from: row.origin_label as string,
        to: row.target_state_code as string,
        text: row.reason as string,
      }));

    const online = Math.max(1, onlineRes.count ?? 1);

    const payload: FeedPayload = {
      items,
      reasons,
      online,
    };

    try {
      const cache = caches.default;
      context.waitUntil(
        cache.put(
          FEED_CACHE_URL,
          new Response(JSON.stringify(payload), {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=3",
            },
          })
        )
      );
    } catch {
      // Ignore cache error
    }

    return jsonResponse(payload);
  } catch (err) {
    console.error("GET /api/feed error:", err);
    return jsonResponse({ items: [], reasons: [], online: 1 }, 200);
  }
};
