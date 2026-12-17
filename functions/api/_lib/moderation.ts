const BLOCKED_TERMS = [
  "fuck",
  "fck",
  "bitch",
  "slur",
  "nigger",
  "nigga",
  "faggot",
  "chink",
  "paki",
  "kike",
  "retard",
  "whore",
  "slut",
  "cunt",
  "rape",
  "kill yourself",
  "kys",
  "madarchod",
  "bhenchod",
  "behenchod",
  "chutiya",
  "randi",
  "bhosdike",
  "gaandu",
  "gandu",
  "harami",
  "kamina",
  "bastard",
  "asshole",
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeForCheck(text: string): string {
  return text
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/@/g, "a")
    .replace(/\$/g, "s");
}

export type ModerationResult =
  | { ok: true; value: string | null }
  | { ok: false; error: string };

export function sanitizeAndModerateReason(raw: unknown): ModerationResult {
  if (raw === undefined || raw === null) {
    return { ok: true, value: null };
  }
  if (typeof raw !== "string") {
    return { ok: false, error: "Invalid vote reason." };
  }

  // Strip control characters and collapse runs of whitespace
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) {
    return { ok: true, value: null };
  }

  if (cleaned.length > 140) {
    return {
      ok: false,
      error: "Vote reason must be 140 characters or fewer.",
    };
  }

  // Block URLs / spam links
  if (/https?:\/\/|www\./i.test(cleaned)) {
    return {
      ok: false,
      error: "Links are not allowed in vote reasons.",
    };
  }

  const normalized = normalizeForCheck(cleaned);
  for (const term of BLOCKED_TERMS) {
    const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, "i");
    if (pattern.test(normalized)) {
      return {
        ok: false,
        error: "Please keep vote reasons respectful and free of slurs or profanity.",
      };
    }
  }

  return { ok: true, value: cleaned };
}
