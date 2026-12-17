import { describe, expect, it } from "vitest";
import { sanitizeAndModerateReason } from "../functions/api/_lib/moderation";

describe("sanitizeAndModerateReason", () => {
  it("normalizes empty or null reasons to null", () => {
    expect(sanitizeAndModerateReason(undefined)).toEqual({ ok: true, value: null });
    expect(sanitizeAndModerateReason(null)).toEqual({ ok: true, value: null });
    expect(sanitizeAndModerateReason("   \n\t  ")).toEqual({ ok: true, value: null });
  });

  it("collapses extra whitespace and strips control characters", () => {
    expect(sanitizeAndModerateReason("  Too   much \u0007 traffic!  ")).toEqual({
      ok: true,
      value: "Too much traffic!",
    });
  });

  it("rejects reasons longer than 140 characters", () => {
    const longText = "a".repeat(141);
    const res = sanitizeAndModerateReason(longText);
    expect(res.ok).toBe(false);
  });

  it("rejects spam URLs", () => {
    expect(sanitizeAndModerateReason("visit https://spam.example")).toEqual({
      ok: false,
      error: "Links are not allowed in vote reasons.",
    });
  });

  it("blocks profanity and leetspeak obfuscations", () => {
    expect(sanitizeAndModerateReason("fck this place").ok).toBe(false);
    expect(sanitizeAndModerateReason("b1tch please").ok).toBe(false);
    expect(sanitizeAndModerateReason("too humid in summer").ok).toBe(true);
  });
});
