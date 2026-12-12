import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { pointWinner } from './engine';
import type { Lineup, Match, MatchEvent, Player, Position, Side, TeamInfo, Zone } from './types';

const KEY = 'vbstats:v2';
const LEGACY_KEY = 'vbstats:v1';

type State = {
  loaded: boolean;
  team: TeamInfo; // my team (home by default)
  opponents: TeamInfo[]; // saved opponent rosters
  matches: Match[];
};

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// Default roster: AUI Women's Volleyball.
const seed: [string, string, Position][] = [
  ['9', 'Oumnia Rida', 'OH'],
  ['2', 'Rim Namiri', 'S'],
  ['', 'Zineb Andaloussi', 'S'],
  ['', 'Meryem Ahmedechrif', 'OH'],
  ['', 'Rim Maouni', 'OH'],
  ['13', 'Hajar Ouardighi', 'OH'],
  ['15', 'Weam Rochdi', 'OH'],
  ['3', 'Nourane Benmansour', 'MB'],
  ['5', 'Amal Kabbaj', 'MB'],
  ['', 'Riham', 'MB'],
  ['', 'Hiba', 'OPP'],
  ['10', 'Iman El Isamy', 'OPP'],
  ['1', 'Aya Kamili', 'L'],
  ['', 'Alaa', 'L'],
];

let state: State = {
  loaded: false,
  team: {
    name: "AUI Women's Volleyball",
    short: 'AUI',
    color: '#1B5E32',
    players: seed.map(([number, name, position]) => ({ id: uid(), number, name, position })),
  },
  opponents: [],
  matches: [],
};

const listeners = new Set<() => void>();
/** Save right away: a match must survive closing or refreshing the tab straight after a tap. */
function save() {
  const { loaded: _loaded, ...data } = state;
  AsyncStorage.setItem(KEY, JSON.stringify(data)).catch(() => {});
}

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
  if (state.loaded) save();
}

export async function loadStore() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      state = { ...state, ...JSON.parse(raw) };
    } else {
      // Carry the roster over from the first version of the app.
      const legacy = await AsyncStorage.getItem(LEGACY_KEY);
      if (legacy) {
        const old = JSON.parse(legacy) as { teamName?: string; roster?: Player[] };
        state = {
          ...state,
          team: { ...state.team, name: old.teamName ?? state.team.name, players: old.roster ?? state.team.players },
        };
      }
    }
  } catch {}
  state = { ...state, loaded: true };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStore<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}

export const useMatch = (id: string | undefined) => useStore((s) => s.matches.find((m) => m.id === id));

export function sortPlayers(players: Player[]) {
  return [...players].sort((a, b) => (Number(a.number) || 999) - (Number(b.number) || 999) || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------
// My team
// ---------------------------------------------------------------------------
export const updateTeam = (patch: Partial<TeamInfo>) => set({ team: { ...state.team, ...patch } });

export function savePlayer(player: Player) {
  const players = state.team.players;
  const exists = players.some((p) => p.id === player.id);
  updateTeam({ players: exists ? players.map((p) => (p.id === player.id ? player : p)) : [...players, player] });
}

export const removePlayer = (id: string) => updateTeam({ players: state.team.players.filter((p) => p.id !== id) });

// ---------------------------------------------------------------------------
// Matches
// ---------------------------------------------------------------------------
export function createMatch(input: { date: string; site: string; bestOf: 3 | 5; home: TeamInfo; away: TeamInfo; us: Side }) {
  const match: Match = {
    id: uid(),
    createdAt: Date.now(),
    date: input.date,
    site: input.site,
    bestOf: input.bestOf,
    home: { ...input.home, players: sortPlayers(input.home.players) },
    away: { ...input.away, players: sortPlayers(input.away.players) },
    events: [],
    us: input.us,
    pregame: 'pending',
  };
  // Remember the opponent roster for next time.
  const opp = [input.home, input.away].find((t) => t.name !== state.team.name);
  const opponents = opp ? [opp, ...state.opponents.filter((o) => o.name !== opp.name)].slice(0, 30) : state.opponents;
  set({ matches: [match, ...state.matches], opponents });
  return match.id;
}

export const deleteMatch = (id: string) => set({ matches: state.matches.filter((m) => m.id !== id) });

function updateMatch(id: string, fn: (m: Match) => Match) {
  set({ matches: state.matches.map((m) => (m.id === id ? fn(m) : m)) });
}

type NewEvent = MatchEvent extends infer E ? (E extends MatchEvent ? Omit<E, 'id' | 'at' | 'set'> : never) : never;

/** Append events (one action can record several stats, e.g. a block assist for two players). */
export function push(matchId: string, set: number, events: NewEvent[]) {
  updateMatch(matchId, (m) => ({
    ...m,
    events: [...m.events, ...events.map((e) => ({ ...e, id: uid(), at: Date.now(), set }) as MatchEvent)],
  }));
}

export function startSet(matchId: string, set: number, first: Side, lineups: Record<Side, Lineup>) {
  push(matchId, set, [{ kind: 'setstart', first, lineups }]);
}

export function undo(matchId: string) {
  updateMatch(matchId, (m) => ({ ...m, events: m.events.slice(0, -1) }));
}

export function deleteEvent(matchId: string, eventId: string) {
  updateMatch(matchId, (m) => ({ ...m, events: m.events.filter((e) => e.id !== eventId) }));
}

export function updatePlayerInMatch(matchId: string, side: Side, player: Player) {
  updateMatch(matchId, (m) => ({ ...m, [side]: { ...m[side], players: m[side].players.map((p) => (p.id === player.id ? player : p)) } }));
}

export function updateMatchInfo(matchId: string, patch: Partial<Pick<Match, 'gameMessage' | 'scoreStatus' | 'pregame' | 'countdownEnd'>>) {
  updateMatch(matchId, (m) => ({ ...m, ...patch }));
}

/** REPLAY: the rally is played again; its stats are discarded (subs, timeouts, cards stay). */
export function replayRally(matchId: string, set: number, side: Side) {
  updateMatch(matchId, (m) => {
    let start = m.events.length;
    for (let i = m.events.length - 1; i >= 0; i--) {
      const e = m.events[i];
      if (e.set !== set || e.kind === 'setstart' || pointWinner(e)) break;
      start = i;
    }
    const kept = m.events.slice(start).filter((e) => e.kind !== 'stat' && e.kind !== 'mark' && e.kind !== 'set');
    const mark: MatchEvent = { kind: 'mark', side, what: 'replay', id: uid(), at: Date.now(), set };
    return { ...m, events: [...m.events.slice(0, start), ...kept, mark] };
  });
}

/** Pass rated 0 on a served ball: the serve becomes an ace and the passer is charged a reception error. */
export function passRatedZero(matchId: string, set: number, side: Side, passerId: string, zone?: Zone) {
  updateMatch(matchId, (m) => {
    const events = [...m.events];
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i];
      if (e.set !== set || e.kind === 'setstart' || pointWinner(e)) break;
      if (e.kind === 'stat' && e.code === 'S0') {
        events[i] = { ...e, code: 'SA' };
        break;
      }
    }
    const re: MatchEvent = { kind: 'stat', side, playerId: passerId, code: 'RE', rating: 0, zone, id: uid(), at: Date.now(), set };
    return { ...m, events: [...events, re] };
  });
}
