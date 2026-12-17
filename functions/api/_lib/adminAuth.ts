import { jsonResponse, timingSafeSecretMatch } from "./crypto";
import type { Env } from "./types";

export async function requireAdminAuth(
  request: Request,
  env: Env
): Promise<Response | null> {
  const configured = env.ADMIN_TOKEN;
  if (!configured) {
    return jsonResponse(
      { error: "ADMIN_TOKEN is not configured on the server." },
      503
    );
  }

  const authHeader = request.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  const ok = await timingSafeSecretMatch(token, configured);
  if (!ok) {
    return jsonResponse({ error: "Invalid admin passphrase." }, 401);
  }

  return null;
}
