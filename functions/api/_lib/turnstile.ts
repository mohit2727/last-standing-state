export async function verifyTurnstile(
  secret: string,
  token: unknown,
  remoteIp: string
): Promise<{ ok: boolean; errorCodes?: string[] }> {
  if (!secret) {
    return { ok: false, errorCodes: ["missing-input-secret"] };
  }
  if (typeof token !== "string" || token.trim().length < 5) {
    return { ok: false, errorCodes: ["missing-input-response"] };
  }

  const form = new URLSearchParams();
  form.set("secret", secret);
  form.set("response", token);
  if (remoteIp) {
    form.set("remoteip", remoteIp);
  }

  const res = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: form,
    }
  );

  if (!res.ok) {
    return { ok: false, errorCodes: [`http-${res.status}`] };
  }

  const outcome = (await res.json()) as {
    success?: boolean;
    "error-codes"?: string[];
  };

  return {
    ok: Boolean(outcome.success),
    errorCodes: outcome["error-codes"],
  };
}
