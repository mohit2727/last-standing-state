import { handleAdminReset } from "../_lib/adminReset";
import { invalidateAllPublicCaches } from "../_lib/gameState";
import { createAdminClient } from "../_lib/supabase";
import type { Env } from "../_lib/types";

export const onRequestPost: PagesFunction<Env> = (context) =>
  handleAdminReset(context.request, context.env, {
    createClient: createAdminClient,
    invalidateCaches: invalidateAllPublicCaches,
  });
