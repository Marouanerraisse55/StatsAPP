import { other, type Match, type MatchEvent, type PassRating, type Player, type Side, type StatCode } from './types';

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------
/** Stats that end the rally, and who wins it. */
const TERMINAL: Partial<Record<StatCode, 'self' | 'opp'>> = { SA: 'self', K: 'self', SE: 'opp', AE: 'opp', BHE: 'opp' };

export const pointWinner = (e: MatchEvent): Side | null => {
  if (e.kind === 'point') return e.side;
  if (e.kind === 'card') return e.color === 'red' ? other(e.side) : null;
  if (e.kind !== 'stat') return null;
  const t = TERMINAL[e.code];
  return t ? (t === 'self' ? e.side : other(e.side)) : null;
};

export const setTarget = (m: Match, set: number) => (set === m.bestOf ? 15 : 25);
export const setsToWin = (m: Match) => Math.ceil(m.bestOf / 2);
export const isSetOver = (target: number, a: number, b: number) => (a >= target || b >= target) && Math.abs(a - b) >= 2;

// ---------------------------------------------------------------------------
// Box score line
// ---------------------------------------------------------------------------
export type Line = {
  gp: number;
  k: number; e: number; ta: number;
  ast: number;
  sa: number; se: number; satt: number;
  re: number; ra: number;
  dig: number;
  bs: number; ba: number; be: number;
  bhe: number;
  p3: number; p2: number; p1: number; p0: number; // rated passes (3-2-1-0)
};
export const emptyLine = (): Line => ({ gp: 0, k: 0, e: 0, ta: 0, ast: 0, sa: 0, se: 0, satt: 0, re: 0, ra: 0, dig: 0, bs: 0, ba: 0, be: 0, bhe: 0, p3: 0, p2: 0, p1: 0, p0: 0 });

function add(l: Line, c: StatCode, rating?: PassRating) {
  if (c === 'RE') l.p0++;
  else if (c === 'R0' && rating) l[`p${rating}`]++;
  switch (c) {
    case 'K': l.k++; l.ta++; break;
    case 'AE': l.e++; l.ta++; break;
    case 'A0': l.ta++; break;
    case 'AST': l.ast++; break;
    case 'SA': l.sa++; l.satt++; break;
    case 'SE': l.se++; l.satt++; break;
    case 'S0': l.satt++; break;
    case 'RE': l.re++; l.ra++; break;
    case 'R0': l.ra++; break;
    case 'DIG': l.dig++; break;
    case 'BS': l.bs++; break;
    case 'BA': l.ba++; break;
    case 'BE': l.be++; break;
    case 'BHE': l.bhe++; break;
  }
}

export const pts = (l: Line) => l.k + l.sa + l.bs + l.ba / 2;
export const hitPct = (l: Line) => (l.ta ? (l.k - l.e) / l.ta : null);
export const teamBlocks = (l: Line) => l.bs + l.ba / 2;
export const ratedPasses = (l: Line) => l.p3 + l.p2 + l.p1 + l.p0;
/** Pass rating average on the 3-point scale. */
export const passAvg = (l: Line) => (ratedPasses(l) ? (3 * l.p3 + 2 * l.p2 + l.p1) / ratedPasses(l) : null);
export function sumLines(lines: Line[]) {
  const t = emptyLine();
  for (const l of lines) for (const k of Object.keys(t) as (keyof Line)[]) if (k !== 'gp') t[k] += l[k];
  return t;
}

/** ".312", "-.050", "1.000" */
export function fmtPct(v: number | null) {
  if (v === null) return '.000';
  const s = Math.abs(v).toFixed(3).replace(/^0/, '');
  return v < 0 ? `-${s}` : s;
}
export const fmtNum = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

// ---------------------------------------------------------------------------
// Replay
// ---------------------------------------------------------------------------
export type TeamState = {
  positions: string[]; // I..VI
  liberos: string[];
  liberoFor: string | null; // player the libero on court replaced
  challenges: number;
  subs: number;
  timeouts: number;
};

export type SetResult = { set: number; home: number; away: number; winner: Side | null };

export type Play = {
  ev: MatchEvent;
  home: number;
  away: number;
  serving: Side;
  point: Side | null;
};

export type Phase =
  | { kind: 'lineup' } // next set needs a lineup
  | { kind: 'over' }
  | { kind: 'serve'; side: Side; server: string | null }
  | { kind: 'reception'; side: Side }
  | { kind: 'set'; side: Side }
  | { kind: 'attack'; side: Side; setter: string | null }
  | { kind: 'dig'; side: Side }
  | { kind: 'assist'; side: Side; kill: MatchEvent; blockError: boolean }
  | { kind: 'block'; side: Side }
  | { kind: 'aceReceiver'; side: Side };

export type Game = {
  set: number; // current set (0 before the first set starts)
  sets: SetResult[];
  won: Record<Side, number>;
  score: Record<Side, number>;
  serving: Side;
  teams: Record<Side, TeamState>;
  plays: Play[];
  phase: Phase;
  finished: boolean;
  winner: Side | null;
  /** Stat lines: side -> playerId ('TEAM' for team stats) -> line, for the whole match and per set. */
  lines: Record<Side, Map<string, Line>>;
  setLines: Map<number, Record<Side, Map<string, Line>>>;
  rally: { sideOut: Record<Side, { won: number; of: number }>; serve: Record<Side, { won: number; of: number }> };
};

const newTeam = (): TeamState => ({ positions: [], liberos: [], liberoFor: null, subs: 0, timeouts: 0, challenges: 0 });

/** Lineups saved before two liberos were supported have a single `libero`. */
export const liberosOf = (lu: { liberos?: string[]; libero?: string | null }) => lu.liberos ?? (lu.libero ? [lu.libero] : []);
export const liberoOnCourt = (t: TeamState) => t.positions.find((id) => t.liberos.includes(id)) ?? null;
const sideMaps = (): Record<Side, Map<string, Line>> => ({ home: new Map(), away: new Map() });

function lineOf(maps: Record<Side, Map<string, Line>>, side: Side, id: string) {
  let l = maps[side].get(id);
  if (!l) maps[side].set(id, (l = emptyLine()));
  return l;
}

const FRONT_ROW = [1, 2, 3]; // positions II, III, IV

export function replay(m: Match): Game {
  const g: Game = {
    set: 0,
    sets: [],
    won: { home: 0, away: 0 },
    score: { home: 0, away: 0 },
    serving: 'home',
    teams: { home: newTeam(), away: newTeam() },
    plays: [],
    phase: { kind: 'lineup' },
    finished: false,
    winner: null,
    lines: sideMaps(),
    setLines: new Map(),
    rally: { sideOut: { home: { won: 0, of: 0 }, away: { won: 0, of: 0 } }, serve: { home: { won: 0, of: 0 }, away: { won: 0, of: 0 } } },
  };
  const played = new Map<number, Record<Side, Set<string>>>();
  const markPlayed = (side: Side, id: string) => played.get(g.set)?.[side].add(id);
  let setOver = false;

  for (const ev of m.events) {
    const servingBefore = g.serving;
    let point: Side | null = null;

    switch (ev.kind) {
      case 'setstart': {
        g.set = ev.set;
        g.score = { home: 0, away: 0 };
        g.serving = ev.first;
        setOver = false;
        played.set(ev.set, { home: new Set(), away: new Set() });
        g.setLines.set(ev.set, sideMaps());
        for (const side of ['home', 'away'] as Side[]) {
          const lu = ev.lineups[side];
          g.teams[side] = { positions: [...lu.positions], liberos: liberosOf(lu), liberoFor: null, subs: 0, timeouts: 0, challenges: 0 };
          lu.positions.forEach((id) => markPlayed(side, id));
        }
        break;
      }
      case 'sub': {
        const t = g.teams[ev.side];
        const i = t.positions.indexOf(ev.outId);
        if (i >= 0) t.positions[i] = ev.inId;
        t.subs++;
        markPlayed(ev.side, ev.inId);
        break;
      }
      case 'libero': {
        const t = g.teams[ev.side];
        const i = t.positions.indexOf(ev.outId);
        if (i >= 0) t.positions[i] = ev.inId;
        // Libero for libero keeps the replaced player; a regular player coming back clears it.
        if (t.liberos.includes(ev.inId)) t.liberoFor = t.liberos.includes(ev.outId) ? t.liberoFor : ev.outId;
        else t.liberoFor = null;
        markPlayed(ev.side, ev.inId);
        break;
      }
      case 'timeout':
        g.teams[ev.side].timeouts++;
        break;
      case 'challenge':
        g.teams[ev.side].challenges++;
        break;
      case 'card':
        point = pointWinner(ev);
        break;
      case 'stat': {
        const id = ev.playerId ?? 'TEAM';
        add(lineOf(g.lines, ev.side, id), ev.code, ev.rating);
        const sl = g.setLines.get(g.set);
        if (sl) add(lineOf(sl, ev.side, id), ev.code, ev.rating);
        if (ev.playerId) markPlayed(ev.side, ev.playerId);
        point = pointWinner(ev);
        break;
      }
      case 'point':
        point = ev.side;
        break;
    }

    if (point && !setOver) {
      const rs = g.rally;
      const receiving = other(servingBefore);
      rs.serve[servingBefore].of++;
      rs.sideOut[receiving].of++;
      if (point === servingBefore) rs.serve[servingBefore].won++;
      else rs.sideOut[receiving].won++;

      g.score[point]++;
      if (point !== g.serving) {
        // Side-out: the team winning serve rotates clockwise (II -> I).
        const t = g.teams[point];
        if (t.positions.length === 6) t.positions = [...t.positions.slice(1), t.positions[0]];
        // Libero cannot play front row: the replaced player comes back.
        const lib = liberoOnCourt(t);
        const li = lib ? t.positions.indexOf(lib) : -1;
        if (li >= 0 && FRONT_ROW.includes(li) && t.liberoFor) {
          t.positions[li] = t.liberoFor;
          t.liberoFor = null;
        }
        g.serving = point;
      }
      if (isSetOver(setTarget(m, g.set), g.score.home, g.score.away)) {
        setOver = true;
        const winner: Side = g.score.home > g.score.away ? 'home' : 'away';
        g.sets.push({ set: g.set, home: g.score.home, away: g.score.away, winner });
        g.won[winner]++;
      }
    }
    g.plays.push({ ev, home: g.score.home, away: g.score.away, serving: servingBefore, point });
  }

  // Sets played (GP)
  for (const [, sides] of played) {
    for (const side of ['home', 'away'] as Side[]) for (const id of sides[side]) lineOf(g.lines, side, id).gp++;
  }
  const need = setsToWin(m);
  g.finished = g.won.home >= need || g.won.away >= need;
  g.winner = g.finished ? (g.won.home > g.won.away ? 'home' : 'away') : null;

  if (!g.set) g.phase = { kind: 'lineup' };
  else {
    // The rally that ended a set can still owe its companion stat (receiver of the ace, setter of the kill, blockers).
    const rp = rallyPhase(m, g);
    const companion = rp.kind === 'aceReceiver' || rp.kind === 'assist' || rp.kind === 'block';
    g.phase = companion || !setOver ? rp : g.finished ? { kind: 'over' } : { kind: 'lineup' };
  }
  return g;
}

/** What the statistician is prompted for next, derived from the events of the current rally. */
function rallyPhase(m: Match, g: Game): Phase {
  const serve: Phase = { kind: 'serve', side: g.serving, server: g.teams[g.serving].positions[0] ?? null };
  const setEvents = m.events.filter((e) => e.set === g.set && (e.kind === 'stat' || e.kind === 'point' || e.kind === 'mark' || e.kind === 'card' || e.kind === 'set'));
  const last = setEvents[setEvents.length - 1];
  if (!last || last.kind === 'point' || last.kind === 'card') return serve;

  // Possession: pass (or dig) -> set -> attack.
  if (last.kind === 'set') return { kind: 'attack', side: last.side, setter: last.playerId };
  if (last.kind === 'mark') {
    switch (last.what) {
      case 'freeball': return { kind: 'set', side: other(last.side) };
      case 'nodig': return { kind: 'set', side: last.side };
      case 'noset': return { kind: 'attack', side: last.side, setter: null };
      default: return serve;
    }
  }
  if (last.kind !== 'stat') return serve;

  switch (last.code) {
    case 'S0': return { kind: 'reception', side: other(last.side) };
    case 'R0': return { kind: 'set', side: last.side };
    case 'DIG': return { kind: 'set', side: last.side };
    case 'A0': return { kind: 'dig', side: other(last.side) };
    case 'SA': return { kind: 'aceReceiver', side: other(last.side) };
    case 'AE': return { kind: 'block', side: other(last.side) };
    case 'K': return { kind: 'assist', side: last.side, kill: last, blockError: false };
    case 'BE': {
      // Blocking error recorded right after a kill: still offer the assist.
      const prev = setEvents[setEvents.length - 2];
      if (prev?.kind === 'stat' && prev.code === 'K') return { kind: 'assist', side: prev.side, kill: prev, blockError: true };
      return serve;
    }
    default: return serve;
  }
}

// ---------------------------------------------------------------------------
// Labels / play-by-play
// ---------------------------------------------------------------------------
export const CODE_LABEL: Record<StatCode, string> = {
  SA: 'Service ace',
  SE: 'Service error',
  S0: 'Serve',
  RE: 'Reception error',
  R0: 'Reception',
  K: 'Kill',
  AE: 'Attack error',
  A0: 'Attack',
  AST: 'Assist',
  DIG: 'Dig',
  BS: 'Block solo',
  BA: 'Block assist',
  BE: 'Blocking error',
  BHE: 'Ball handling error',
};

export function playerLabel(p: Player | undefined) {
  if (!p) return 'Team';
  return `#${p.number || '–'} ${p.name}`;
}

export function describe(m: Match, e: MatchEvent): string | null {
  const find = (side: Side, id: string | null) => (id ? m[side].players.find((p) => p.id === id) : undefined);
  switch (e.kind) {
    case 'setstart': return `Set ${e.set} starts · ${m[e.first].short} serves first`;
    case 'stat': {
      const rating = e.code === 'R0' && e.rating ? ` (${e.rating})` : e.code === 'RE' && e.playerId ? ' (0)' : '';
      return `${CODE_LABEL[e.code]}${rating}${e.code === 'RE' && !e.playerId ? ' (team)' : ''} by ${playerLabel(find(e.side, e.playerId))}`;
    }
    case 'point': return `Point ${m[e.side].short} · ${e.reason}`;
    case 'sub': return `Substitution ${m[e.side].short}: ${playerLabel(find(e.side, e.inId))} for ${playerLabel(find(e.side, e.outId))}`;
    case 'libero': return `Libero ${m[e.side].short}: ${playerLabel(find(e.side, e.inId))} for ${playerLabel(find(e.side, e.outId))}`;
    case 'timeout': return `Timeout ${m[e.side].short}`;
    case 'card': return `${e.color === 'red' ? 'Red' : 'Yellow'} card ${m[e.side].short}${e.playerId ? ` ${playerLabel(find(e.side, e.playerId))}` : ' (team)'}`;
    case 'challenge': return `Challenge ${m[e.side].short}: ${e.result}`;
    case 'set': return `Set by ${playerLabel(find(e.side, e.playerId))}`;
    case 'mark':
      if (e.what === 'freeball') return `Free ball / overpass by ${m[e.side].short}`;
      if (e.what === 'replay') return 'Replay (rally replayed)';
      return null;
  }
}
