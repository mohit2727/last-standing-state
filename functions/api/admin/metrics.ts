import { jsonResponse } from "../_lib/crypto";
import { requireAdminAuth } from "../_lib/adminAuth";
import { createAdminClient } from "../_lib/supabase";
import type { Env } from "../_lib/types";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const authErr = await requireAdminAuth(context.request, context.env);
  if (authErr) return authErr;

  try {
    const supabase = createAdminClient(context.env);
    const { data, error } = await supabase.rpc("get_admin_metrics");

    if (error) {
      console.error("get_admin_metrics RPC error:", error);
      return jsonResponse({ error: "Failed to load admin metrics." }, 500);
    }

    return jsonResponse(data);
  } catch (err) {
    console.error("GET /api/admin/metrics error:", err);
    return jsonResponse({ error: "Internal server error." }, 500);
  }
};
