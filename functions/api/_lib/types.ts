export interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  TURNSTILE_SECRET_KEY: string;
  IP_HASH_SALT: string;
  ADMIN_TOKEN?: string;
  SITE_URL?: string;
}

export interface StateRow {
  code: string;
  name: string;
  kind: "state" | "ut";
  is_active: boolean;
  eliminated_day: number | null;
  sort_order: number;
}

export interface OriginCount {
  label: string;
  votes: number;
}

export interface TopStateBreakdown {
  id: string;
  name: string;
  votes: number;
  origins: OriginCount[];
}

export interface DailyRoundRow {
  id: number;
  game_id: number;
  day_number: number;
  utc_date: string;
  ends_at: string;
  status: "open" | "tallied";
  eliminated_state_code: string | null;
  total_votes: number;
  total_guessers: number;
  correct_guesses: number;
  top_breakdown: TopStateBreakdown[];
  voter_origin_breakdown: Record<
    string,
    {
      day: number;
      votes: number;
      from: OriginCount[];
      since: number;
    }
  >;
}

export interface GameRow {
  id: number;
  slug: string;
  title: string;
  starts_on: string;
  current_day: number;
  status: "active" | "finished";
  winner_state_code: string | null;
}
