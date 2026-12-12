import { fmtPct, passAvg, ratedPasses, type Game, type Line } from './engine';
import { other, type Match, type Player, type Side, type Zone } from './types';

/** Positions I..VI (index 0..5) -> zone. Front row II, III, IV are zones 2, 3, 4. */
export const POSITION_ZONE: Zone[] = ['1', '2', '3', '4', '5', '6'];

/** Default attack zone from where the attacker stands: front row 4 / 3 / 2, back row = B. */
export function attackZoneFor(positionIndex: number): Zone {
  if (positionIndex === 3) return '4';
  if (positionIndex === 2) return '3';
  if (positionIndex === 1) return '2';
  return 'B';
}

/** Default serve zone from where the passer stands. */
export const serveZoneFor = (positionIndex: number): Zone | undefined => POSITION_ZONE[positionIndex];

export const ATTACK_ZONES: Zone[] = ['4', '3', '2', 'B'];
export const ATTACK_ZONE_LABEL: Record<string, string> = { '4': 'Zone 4 (left)', '3': 'Zone 3 (middle)', '2': 'Zone 2 (right)', B: 'Back row' };
export const SERVE_ZONES: Zone[] = ['1', '2', '3', '4', '5', '6'];

type AttackCell = { ta: number; k: number; e: number };
const cell = (): AttackCell => ({ ta: 0, k: 0, e: 0 });
export const cellPct = (c: AttackCell) => fmtPct(c.ta ? (c.k - c.e) / c.ta : null);
export const share = (n: number, total: number) => (total ? `${Math.round((n / total) * 100)}%` : '-');

export type Scout = {
  side: Side;
  /** Attacks by this team per zone. */
  attack: { zones: Record<string, AttackCell>; total: AttackCell; untagged: number };
  /** Per attacker: zones used. */
  attackers: { player: Player; zones: Record<string, AttackCell>; total: AttackCell }[];
  /** Where this team's serves landed on the opponent's court (from the opponent's receptions). */
  serveZones: Record<string, { n: number; aces: number; poor: number }>;
  serveZonesTotal: number;
  /** Per server. */
  servers: { player: Player; att: number; aces: number; errors: number; zones: Record<string, number> }[];
  /** This team's passers under the opponent's serve, weakest first. */
  passers: { player: Player; line: Line; bad: number; badPct: number }[];
};

export function scout(m: Match, g: Game, side: Side): Scout {
  const opp = other(side);
  const players = new Map(m[side].players.map((p) => [p.id, p]));
  const attack: Scout['attack'] = { zones: { '4': cell(), '3': cell(), '2': cell(), B: cell() }, total: cell(), untagged: 0 };
  const byAttacker = new Map<string, { zones: Record<string, AttackCell>; total: AttackCell }>();
  const serveZones: Scout['serveZones'] = Object.fromEntries(SERVE_ZONES.map((z) => [z, { n: 0, aces: 0, poor: 0 }]));
  let serveZonesTotal = 0;
  const servers = new Map<string, { att: number; aces: number; errors: number; zones: Record<string, number> }>();
  let lastServer: string | null = null;

  for (const e of m.events) {
    if (e.kind !== 'stat') continue;
    // Attacks by this team
    if (e.side === side && (e.code === 'K' || e.code === 'AE' || e.code === 'A0')) {
      const z = e.zone ?? null;
      const add = (c: AttackCell) => {
        c.ta++;
        if (e.code === 'K') c.k++;
        if (e.code === 'AE') c.e++;
      };
      add(attack.total);
      if (z && attack.zones[z]) add(attack.zones[z]);
      else attack.untagged++;
      if (e.playerId) {
        let a = byAttacker.get(e.playerId);
        if (!a) byAttacker.set(e.playerId, (a = { zones: { '4': cell(), '3': cell(), '2': cell(), B: cell() }, total: cell() }));
        add(a.total);
        if (z && a.zones[z]) add(a.zones[z]);
      }
    }
    // Serves by this team
    if (e.side === side && (e.code === 'S0' || e.code === 'SA' || e.code === 'SE')) {
      lastServer = e.playerId;
      if (e.playerId) {
        let s = servers.get(e.playerId);
        if (!s) servers.set(e.playerId, (s = { att: 0, aces: 0, errors: 0, zones: {} }));
        s.att++;
        if (e.code === 'SA') s.aces++;
        if (e.code === 'SE') s.errors++;
      }
    } else if (e.side === opp && (e.code === 'S0' || e.code === 'SA' || e.code === 'SE')) {
      lastServer = null;
    }
    // Where our serve landed = opponent's reception zone
    if (e.side === opp && (e.code === 'R0' || e.code === 'RE') && e.zone) {
      const z = serveZones[e.zone];
      if (z) {
        z.n++;
        serveZonesTotal++;
        if (e.code === 'RE') z.aces++;
        if (e.rating === 1) z.poor++;
        if (lastServer) {
          const s = servers.get(lastServer);
          if (s) s.zones[e.zone] = (s.zones[e.zone] ?? 0) + 1;
        }
      }
    }
  }

  const passers = m[side].players
    .map((player) => {
      const line = g.lines[side].get(player.id);
      if (!line || !ratedPasses(line)) return null;
      const bad = line.p1 + line.p0;
      return { player, line, bad, badPct: bad / ratedPasses(line) };
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => b.line.p0 - a.line.p0 || b.bad - a.bad || b.badPct - a.badPct);

  return {
    side,
    attack,
    attackers: [...byAttacker.entries()]
      .map(([id, a]) => ({ player: players.get(id)!, ...a }))
      .filter((a) => a.player)
      .sort((a, b) => b.total.ta - a.total.ta),
    serveZones,
    serveZonesTotal,
    servers: [...servers.entries()]
      .map(([id, s]) => ({ player: players.get(id)!, ...s }))
      .filter((s) => s.player)
      .sort((a, b) => b.att - a.att),
    passers,
  };
}

const topKey = (rec: Record<string, number>) => Object.entries(rec).sort((a, b) => b[1] - a[1])[0];

/** Plain-language key points for the reports. */
export function keyPoints(m: Match, s: Scout): string[] {
  const team = m[s.side].short;
  const out: string[] = [];
  const zones = ATTACK_ZONES.map((z) => [z, s.attack.zones[z].ta] as [string, number]).filter(([, n]) => n > 0);
  const tagged = zones.reduce((n, [, v]) => n + v, 0);
  if (tagged) {
    const [z, n] = zones.sort((a, b) => b[1] - a[1])[0];
    const c = s.attack.zones[z];
    out.push(`${team} attacks most from ${ATTACK_ZONE_LABEL[z].toLowerCase()}: ${share(n, tagged)} of attacks (${c.k} kills, ${c.e} errors, ${cellPct(c)}).`);
    const eff = (zz: string) => (s.attack.zones[zz].k - s.attack.zones[zz].e) / s.attack.zones[zz].ta;
    const best = ATTACK_ZONES.filter((zz) => s.attack.zones[zz].ta >= 3).sort((a, b) => eff(b) - eff(a))[0];
    if (best && best !== z) out.push(`Most efficient zone: ${ATTACK_ZONE_LABEL[best].toLowerCase()} (${cellPct(s.attack.zones[best])}).`);
  }
  const top = s.attackers[0];
  if (top) {
    const fav = topKey(Object.fromEntries(Object.entries(top.zones).map(([k, v]) => [k, v.ta])));
    out.push(`Top attacker: #${top.player.number || '–'} ${top.player.name}, ${top.total.ta} attacks, ${top.total.k} kills${fav && fav[1] ? `, mostly from ${ATTACK_ZONE_LABEL[fav[0]].toLowerCase()}` : ''}.`);
  }
  if (s.serveZonesTotal) {
    const [z, v] = Object.entries(s.serveZones).sort((a, b) => b[1].n - a[1].n)[0];
    out.push(`${team} serves most to zone ${z}: ${share(v.n, s.serveZonesTotal)} of tracked serves${v.aces ? `, ${v.aces} ace${v.aces > 1 ? 's' : ''}` : ''}.`);
  }
  const weak = s.passers[0];
  if (weak && weak.bad > 0) {
    out.push(
      `Weakest passer: #${weak.player.number || '–'} ${weak.player.name}: ${weak.line.p0} reception error${weak.line.p0 === 1 ? '' : 's'}, ${weak.line.p1} poor pass${weak.line.p1 === 1 ? '' : 'es'} out of ${ratedPasses(weak.line)} (avg ${passAvg(weak.line)?.toFixed(2)}).`,
    );
  }
  if (!out.length) out.push('Not enough tagged actions yet.');
  return out;
}
