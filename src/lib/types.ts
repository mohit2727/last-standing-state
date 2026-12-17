export interface StateInfo {
  code: string;
  name: string;
  kind: "state" | "ut";
  isActive: boolean;
  eliminatedDay: number | null;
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

export interface TalliedRoundSummary {
  day: number;
  eliminated: string | null;
  eliminatedName: string | null;
  total: number;
  guessers: number;
  right: number;
  top: TopStateBreakdown[];
}

export interface VoterOriginDetail {
  day: number;
  votes: number;
  from: OriginCount[];
  since: number;
}

export interface GameStatePayload {
  game: {
    id: number;
    slug: string;
    title: string;
    startsOn: string;
    status: "active" | "finished";
    winner: string | null;
  };
  day: number;
  ends: number;
  total: number;
  activeCount: number;
  states: StateInfo[];
  elim: Record<string, number>;
  last: TalliedRoundSummary | null;
  graveyard: TalliedRoundSummary[];
  by: Record<string, VoterOriginDetail>;
  me: {
    vote: string | null;
    guess: string | null;
    lastGuess: {
      day: number;
      state: string;
      correct: boolean | null;
    } | null;
    streak: number;
    bestStreak: number;
  };
}

export interface LiveVoteItem {
  id: number;
  at: number;
  from: string;
  to: string;
}

export interface VoteReasonItem {
  id: number;
  at: number;
  from: string;
  to: string;
  text: string;
}

export interface FeedPayload {
  items: LiveVoteItem[];
  reasons: VoteReasonItem[];
  online: number;
}
