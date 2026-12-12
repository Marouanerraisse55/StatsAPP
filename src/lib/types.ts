export type Side = 'home' | 'away';
export const other = (s: Side): Side => (s === 'home' ? 'away' : 'home');

export type Position = 'OH' | 'MB' | 'OPP' | 'S' | 'L' | 'DS';

export type Player = {
  id: string;
  number: string;
  name: string;
  position: Position;
};

export type TeamInfo = {
  name: string;
  short: string; // 2-4 letter code shown on the scoreboard
  color: string;
  players: Player[];
};

/**
 * NCAA stat codes (2026 NCAA Volleyball Statisticians' Manual).
 * S0 / R0 / A0 are the "zero" outcomes: the ball stays in play.
 */
export type StatCode =
  | 'SA' // service ace
  | 'SE' // service error
  | 'S0' // serve in play
  | 'RE' // reception error (player, or team reception error when playerId is null)
  | 'R0' // reception attempt kept in play
  | 'K' // kill
  | 'AE' // attack error
  | 'A0' // attack kept in play
  | 'AST' // assist
  | 'DIG'
  | 'BS' // block solo
  | 'BA' // block assist
  | 'BE' // blocking error
  | 'BHE'; // ball-handling error

/**
 * Court zone. Attacks (K, AE, A0): where the ball was hit from, front row '4' '3' '2' or 'B' (back row).
 * Receptions (R0, RE): where the serve landed on the receiving court, '1'-'6'.
 */
export type Zone = '1' | '2' | '3' | '4' | '5' | '6' | 'B';

/** Serve-receive pass quality: 3 perfect, 2 good, 1 poor, 0 error (ace). */
export type PassRating = 0 | 1 | 2 | 3;

/** Positions I..VI (index 0 = position I, the server). Up to two liberos. */
export type Lineup = { positions: string[]; liberos: string[]; /** @deprecated single libero (old data) */ libero?: string | null };

type Base = { id: string; set: number; at: number };

export type MatchEvent = Base &
  (
    | { kind: 'setstart'; first: Side; lineups: Record<Side, Lineup> }
    | { kind: 'stat'; side: Side; playerId: string | null; code: StatCode; rating?: PassRating; zone?: Zone }
    | { kind: 'point'; side: Side; reason: string } // point awarded without a player stat
    | { kind: 'sub'; side: Side; outId: string; inId: string }
    | { kind: 'libero'; side: Side; outId: string; inId: string }
    | { kind: 'timeout'; side: Side }
    | { kind: 'card'; side: Side; playerId: string | null; color: 'yellow' | 'red' } // red card = point to the opponent
    | { kind: 'challenge'; side: Side; result: 'successful' | 'unsuccessful' }
    | { kind: 'set'; side: Side; playerId: string } // who set the ball (assist if the attack is a kill)
    // Workflow markers: no stat, they only move the rally prompt along.
    | { kind: 'mark'; side: Side; what: 'noassist' | 'noblock' | 'nodig' | 'noreceiver' | 'freeball' | 'replay' | 'noset' }
  );

export type Match = {
  id: string;
  createdAt: number;
  date: string;
  site: string;
  bestOf: 3 | 5;
  home: TeamInfo;
  away: TeamInfo;
  events: MatchEvent[];
  /** Which side is my team (for the "our team" and "opponent" reports). */
  us?: Side;
  gameMessage?: string;
  scoreStatus?: string;
  /** Pre-game countdown: pending until started or dismissed. */
  pregame?: 'pending' | 'running' | 'done';
  countdownEnd?: number;
};
