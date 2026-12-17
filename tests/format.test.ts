import { describe, expect, it } from "vitest";
import { resolveOriginGeo } from "../functions/api/_lib/geo";
import {
  formatCompactNumber,
  formatCountdown,
  formatRelativeAge,
} from "../src/lib/format";

describe("format helpers", () => {
  it("formats countdown HH:MM:SS cleanly", () => {
    const now = 1_000_000;
    expect(formatCountdown(now + 3661_000, now)).toBe("01:01:01");
    expect(formatCountdown(now - 5000, now)).toBe("00:00:00");
  });

  it("formats compact numbers", () => {
    expect(formatCompactNumber(950)).toBe("950");
    expect(formatCompactNumber(1500)).toBe("1.5k");
    expect(formatCompactNumber(25482)).toBe("25k");
  });

  it("formats relative ages", () => {
    const now = 1_000_000;
    expect(formatRelativeAge(now - 3000, now)).toBe("now");
    expect(formatRelativeAge(now - 45_000, now)).toBe("45s");
    expect(formatRelativeAge(now - 180_000, now)).toBe("3m");
  });
});

describe("resolveOriginGeo", () => {
  it("prefers Indian state region when cf.country is IN", () => {
    const req = new Request("https://example.com");
    (req as Request & { cf?: unknown }).cf = {
      country: "IN",
      region: "Maharashtra",
    };
    expect(resolveOriginGeo(req)).toEqual({
      country: "IN",
      region: "Maharashtra",
      label: "Maharashtra",
    });
  });

  it("uses country display name for non-IN visitors", () => {
    const req = new Request("https://example.com");
    (req as Request & { cf?: unknown }).cf = {
      country: "US",
      region: "California",
    };
    expect(resolveOriginGeo(req)).toEqual({
      country: "US",
      region: "California",
      label: "United States",
    });
  });
});
