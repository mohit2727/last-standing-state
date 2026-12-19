export interface AdminSummaryMetrics {
  total_page_views: number;
  total_unique_visitors: number;
  today_page_views: number;
  today_unique_visitors: number;
  total_votes_all_time: number;
  total_guesses_all_time: number;
  today_votes: number;
  today_guesses: number;
  avg_daily_visits: number;
  avg_daily_unique_visitors: number;
  avg_daily_votes: number;
  avg_daily_guesses: number;
  guess_accuracy_pct: number;
  online_now: number;
  active_states: number;
  eliminated_states: number;
  current_day: number;
  game_status: "active" | "finished";
  winner_state_code: string | null;
  top_streak: number;
  avg_streak: number;
}

export interface AdminDailyPoint {
  date: string;
  day_number: number | null;
  page_views: number;
  unique_visitors: number;
  votes: number;
  guesses: number;
  correct_guesses: number;
  eliminated_code: string | null;
  eliminated_name: string | null;
}

export interface AdminHourlyPoint {
  hour: string;
  visitors: number;
  votes: number;
  guesses: number;
}

export interface AdminTargetPoint {
  code: string;
  name: string;
  votes: number;
}

export interface AdminGuessPoint {
  code: string;
  name: string;
  guesses: number;
}

export interface AdminOriginPoint {
  label: string;
  visitors: number;
  votes: number;
}

export interface AdminRecentActivity {
  id: number;
  day_number: number;
  target_code: string;
  target_name: string;
  origin_label: string;
  reason: string | null;
  created_at: string;
}

export interface AdminMetricsPayload {
  summary: AdminSummaryMetrics;
  daily_series: AdminDailyPoint[];
  hourly_series: AdminHourlyPoint[];
  today_targets: AdminTargetPoint[];
  today_guesses: AdminGuessPoint[];
  top_origins: AdminOriginPoint[];
  recent_activity: AdminRecentActivity[];
}

export interface AdminResetResult {
  ok: boolean;
  current_day: number;
  starts_on: string;
  votes_cleared: number;
  guesses_cleared: number;
  rounds_cleared: number;
  streaks_cleared: number;
  states_restored: number;
  visitors_cleared: number;
  traffic_cleared: number;
}
