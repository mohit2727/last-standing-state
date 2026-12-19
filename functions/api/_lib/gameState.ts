import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  DailyRoundRow,
  GameRow,
  OriginCount,
  StateRow,
  TopStateBreakdown,
} from "./types";

const PUBLIC_STATE_CACHE_URL = "https://lss-internal.cache/api/public-state-v1";
export const PUBLIC_FEED_CACHE_URL = "https://lss-internal.cache/api/public-feed-v1";

export interface PublicGameSnapshot {
  game: {
    id: number;
    slug: string;
    title: string;
    startsOn: string;
    status: "active" | "finished";
    winner: string | null;
  };
  day: number;
  ends: number;
  total: number;
  activeCount: number;
  states: Array<{
    code: string;
    name: string;
    kind: "state" | "ut";
    isActive: boolean;
    eliminatedDay: number | null;
  }>;
  elim: Record<string, number>;
  last: {
    day: number;
    eliminated: string | null;
    eliminatedName: string | null;
    top: TopStateBreakdown[];
    total: number;
    guessers: number;
    right: number;
  } | null;
  graveyard: Array<{
    day: number;
    eliminated: string | null;
    eliminatedName: string | null;
    total: number;
    guessers: number;
    right: number;
    top: TopStateBreakdown[];
  }>;
  by: Record<
    string,
    {
      day: number;
      votes: number;
      from: OriginCount[];
      since: number;
    }
  >;
}

export async function invalidatePublicStateCache(): Promise<void> {
  try {
    const cache = caches.default;
    await cache.delete(PUBLIC_STATE_CACHE_URL);
  } catch {
    // Ignore cache API errors in unsupported local environments
  }
}

export async function invalidateAllPublicCaches(): Promise<void> {
  try {
    const cache = caches.default;
    await Promise.all([
      cache.delete(PUBLIC_STATE_CACHE_URL),
      cache.delete(PUBLIC_FEED_CACHE_URL),
    ]);
  } catch {
    // Ignore cache API errors in unsupported local environments
  }
}

export async function ensureActiveGameAndRound(supabase: SupabaseClient) {
  const { data: game, error: gameErr } = await supabase
    .from("games")
    .select("id, slug, title, starts_on, current_day, status, winner_state_code")
    .eq("slug", "season-1")
    .single<GameRow>();

  if (gameErr || !game) {
    throw new Error(gameErr?.message || "Game not found");
  }

  if (game.status === "active") {
    const { data: openRound } = await supabase
      .from("daily_rounds")
      .select("id, ends_at")
      .eq("game_id", game.id)
      .eq("status", "open")
      .order("day_number", { ascending: true })
      .limit(1)
      .maybeSingle<{ id: number; ends_at: string }>();

    if (openRound && new Date(openRound.ends_at).getTime() <= Date.now()) {
      await supabase.rpc("run_due_tallies");
      await invalidatePublicStateCache();
      const { data: refreshedGame } = await supabase
        .from("games")
        .select("id, slug, title, starts_on, current_day, status, winner_state_code")
        .eq("id", game.id)
        .single<GameRow>();
      return refreshedGame || game;
    }
  }

  return game;
}

export async function getPublicGameSnapshot(
  supabase: SupabaseClient
): Promise<PublicGameSnapshot> {
  try {
    const cache = caches.default;
    const cached = await cache.match(PUBLIC_STATE_CACHE_URL);
    if (cached) {
      const payload = (await cached.json()) as PublicGameSnapshot;
      if (payload.ends > Date.now() || payload.game.status === "finished") {
        return payload;
      }
    }
  } catch {
    // Cache miss or unsupported
  }

  const game = await ensureActiveGameAndRound(supabase);

  const [statesRes, roundsRes] = await Promise.all([
    supabase
      .from("states")
      .select("code, name, kind, is_active, eliminated_day, sort_order")
      .order("sort_order", { ascending: true }),
    supabase
      .from("daily_rounds")
      .select(
        "id, game_id, day_number, utc_date, ends_at, status, eliminated_state_code, total_votes, total_guessers, correct_guesses, top_breakdown, voter_origin_breakdown"
      )
      .eq("game_id", game.id)
      .order("day_number", { ascending: false }),
  ]);

  if (statesRes.error) {
    throw new Error(statesRes.error.message);
  }
  if (roundsRes.error) {
    throw new Error(roundsRes.error.message);
  }

  const states = (statesRes.data || []) as StateRow[];
  const rounds = (roundsRes.data || []) as DailyRoundRow[];
  const stateNameMap = new Map(states.map((s) => [s.code, s.name]));

  const openRound = rounds.find((r) => r.status === "open");
  const talliedRounds = rounds.filter((r) => r.status === "tallied");

  const currentDay = openRound ? openRound.day_number : game.current_day;
  const ends = openRound
    ? new Date(openRound.ends_at).getTime()
    : Date.now();

  let totalVotesToday = 0;
  if (openRound) {
    const { data: countData } = await supabase.rpc("get_open_round_vote_count", {
      p_game_id: game.id,
      p_day_number: openRound.day_number,
    });
    totalVotesToday = typeof countData === "number" ? countData : 0;
  }

  const elim: Record<string, number> = {};
  let activeCount = 0;
  for (const s of states) {
    if (s.is_active) {
      activeCount += 1;
    } else if (s.eliminated_day !== null) {
      elim[s.code] = s.eliminated_day;
    }
  }

  const graveyard = talliedRounds.map((r) => ({
    day: r.day_number,
    eliminated: r.eliminated_state_code,
    eliminatedName: r.eliminated_state_code
      ? stateNameMap.get(r.eliminated_state_code) || r.eliminated_state_code
      : null,
    total: r.total_votes,
    guessers: r.total_guessers,
    right: r.correct_guesses,
    top: Array.isArray(r.top_breakdown) ? r.top_breakdown : [],
  }));

  const latestTallied = graveyard[0] || null;
  const latestTalliedRow = talliedRounds[0];
  const by: PublicGameSnapshot["by"] =
    latestTalliedRow && latestTalliedRow.voter_origin_breakdown
      ? latestTalliedRow.voter_origin_breakdown
      : {};

  // Also preserve voter origin breakdowns for any eliminated state from earlier days
  for (const r of talliedRounds.slice(1)) {
    if (
      r.eliminated_state_code &&
      r.voter_origin_breakdown &&
      r.voter_origin_breakdown[r.eliminated_state_code]
    ) {
      by[r.eliminated_state_code] =
        r.voter_origin_breakdown[r.eliminated_state_code];
    }
  }

  const snapshot: PublicGameSnapshot = {
    game: {
      id: game.id,
      slug: game.slug,
      title: game.title,
      startsOn: game.starts_on,
      status: game.status,
      winner: game.winner_state_code,
    },
    day: currentDay,
    ends,
    total: totalVotesToday,
    activeCount,
    states: states.map((s) => ({
      code: s.code,
      name: s.name,
      kind: s.kind,
      isActive: s.is_active,
      eliminatedDay: s.eliminated_day,
    })),
    elim,
    last: latestTallied,
    graveyard,
    by,
  };

  try {
    const cache = caches.default;
    await cache.put(
      PUBLIC_STATE_CACHE_URL,
      new Response(JSON.stringify(snapshot), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=5",
        },
      })
    );
  } catch {
    // Ignore cache put failures
  }

  return snapshot;
}
