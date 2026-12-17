import { describe, expect, it } from "vitest";
import { timingSafeSecretMatch } from "../functions/api/_lib/crypto";

describe("timingSafeSecretMatch", () => {
  it("matches identical secrets and rejects mismatches or empty values", async () => {
    expect(await timingSafeSecretMatch("secret-123", "secret-123")).toBe(true);
    expect(await timingSafeSecretMatch("secret-123", "secret-124")).toBe(false);
    expect(await timingSafeSecretMatch("short", "much-longer-secret")).toBe(false);
    expect(await timingSafeSecretMatch("", "secret-123")).toBe(false);
    expect(await timingSafeSecretMatch("secret-123", "")).toBe(false);
  });
});
