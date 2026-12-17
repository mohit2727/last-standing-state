import { isValidUuid, jsonResponse } from "./_lib/crypto";
import { getPublicGameSnapshot } from "./_lib/gameState";
import { resolveOriginGeo } from "./_lib/geo";
import { createAdminClient } from "./_lib/supabase";
import type { Env } from "./_lib/types";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  try {
    const supabase = createAdminClient(context.env);
    const snapshot = await getPublicGameSnapshot(supabase);

    const url = new URL(context.request.url);
    const deviceParam = url.searchParams.get("d");
    const isInitialVisit = url.searchParams.get("v") === "1";

    if (isInitialVisit && isValidUuid(deviceParam)) {
      const origin = resolveOriginGeo(context.request);
      context.waitUntil(
        Promise.resolve(
          supabase.rpc("record_visit", {
            p_device_id: deviceParam,
            p_country: origin.country,
            p_label: origin.label,
          })
        ).then(
          () => undefined,
          () => undefined
        )
      );
    }

    let me: {
      vote: string | null;
      guess: string | null;
      lastGuess: { day: number; state: string; correct: boolean | null } | null;
      streak: number;
      bestStreak: number;
    } = {
      vote: null,
      guess: null,
      lastGuess: null,
      streak: 0,
      bestStreak: 0,
    };

    if (isValidUuid(deviceParam)) {
      const prevDay = snapshot.last ? snapshot.last.day : null;
      const [voteRes, guessRes, prevGuessRes, streakRes] = await Promise.all([
        supabase
          .from("votes")
          .select("target_state_code")
          .eq("game_id", snapshot.game.id)
          .eq("day_number", snapshot.day)
          .eq("device_id", deviceParam)
          .maybeSingle<{ target_state_code: string }>(),
        supabase
          .from("guesses")
          .select("predicted_state_code")
          .eq("game_id", snapshot.game.id)
          .eq("day_number", snapshot.day)
          .eq("device_id", deviceParam)
          .maybeSingle<{ predicted_state_code: string }>(),
        prevDay !== null
          ? supabase
              .from("guesses")
              .select("predicted_state_code, is_correct")
              .eq("game_id", snapshot.game.id)
              .eq("day_number", prevDay)
              .eq("device_id", deviceParam)
              .maybeSingle<{
                predicted_state_code: string;
                is_correct: boolean | null;
              }>()
          : Promise.resolve({ data: null }),
        supabase
          .from("player_streaks")
          .select("current_streak, best_streak, last_correct_day")
          .eq("device_id", deviceParam)
          .maybeSingle<{
            current_streak: number;
            best_streak: number;
            last_correct_day: number | null;
          }>(),
      ]);

      const rawStreak = streakRes.data?.current_streak ?? 0;
      const lastCorrectDay = streakRes.data?.last_correct_day ?? null;
      const streakActive =
        lastCorrectDay !== null &&
        (lastCorrectDay >= snapshot.day - 1 ||
          (snapshot.last !== null && lastCorrectDay >= snapshot.last.day));

      me = {
        vote: voteRes.data?.target_state_code ?? null,
        guess: guessRes.data?.predicted_state_code ?? null,
        lastGuess:
          prevDay !== null && prevGuessRes.data
            ? {
                day: prevDay,
                state: prevGuessRes.data.predicted_state_code,
                correct: prevGuessRes.data.is_correct,
              }
            : null,
        streak: streakActive ? rawStreak : 0,
        bestStreak: streakRes.data?.best_streak ?? 0,
      };
    }

    return jsonResponse({
      ...snapshot,
      me,
    });
  } catch (err) {
    console.error("GET /api/state error:", err);
    return jsonResponse(
      { error: "Unable to load game state right now." },
      500
    );
  }
};
