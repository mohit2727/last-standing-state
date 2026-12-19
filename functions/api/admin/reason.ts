import { jsonResponse } from "../_lib/crypto";
import { requireAdminAuth } from "../_lib/adminAuth";
import { invalidateAllPublicCaches } from "../_lib/gameState";
import { createAdminClient } from "../_lib/supabase";
import type { Env } from "../_lib/types";

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const authErr = await requireAdminAuth(context.request, context.env);
  if (authErr) return authErr;

  try {
    const url = new URL(context.request.url);
    const idRaw = url.searchParams.get("id");
    const voteId = Number(idRaw);

    if (!Number.isInteger(voteId) || voteId <= 0) {
      return jsonResponse({ error: "Invalid vote id." }, 400);
    }

    const supabase = createAdminClient(context.env);
    const { error } = await supabase
      .from("votes")
      .update({ reason: null })
      .eq("id", voteId);

    if (error) {
      console.error("Reason moderation delete error:", error);
      return jsonResponse({ error: "Failed to clear vote reason." }, 500);
    }

    context.waitUntil(invalidateAllPublicCaches());

    return jsonResponse({ ok: true, id: voteId });
  } catch (err) {
    console.error("DELETE /api/admin/reason error:", err);
    return jsonResponse({ error: "Internal server error." }, 500);
  }
};
