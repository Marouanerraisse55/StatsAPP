import {
  describe,
  emptyLine,
  fmtNum,
  fmtPct,
  hitPct,
  passAvg,
  pts,
  ratedPasses,
  replay,
  sumLines,
  teamBlocks,
  type Game,
  type Line,
} from './engine';
import { ATTACK_ZONE_LABEL, ATTACK_ZONES, cellPct, keyPoints, scout, share, type Scout } from './scout';
import { other, type Match, type Player, type Side } from './types';

export type Column = { key: string; label: string; value: (l: Line) => string; bold?: boolean };
export type Group = { title: string; columns: Column[] };

const n = (v: number) => String(v);

/** Official NCAA Volleyball Detailed Box Score columns. */
export const GROUPS: Group[] = [
  { title: '', columns: [{ key: 'gp', label: 'SP', value: (l) => n(l.gp) }] },
  {
    title: 'Attack',
    columns: [
      { key: 'k', label: 'K', value: (l) => n(l.k), bold: true },
      { key: 'e', label: 'E', value: (l) => n(l.e) },
      { key: 'ta', label: 'TA', value: (l) => n(l.ta) },
      { key: 'pct', label: 'PCT', value: (l) => fmtPct(hitPct(l)), bold: true },
    ],
  },
  { title: 'Set', columns: [{ key: 'ast', label: 'A', value: (l) => n(l.ast) }] },
  {
    title: 'Serve',
    columns: [
      { key: 'sa', label: 'SA', value: (l) => n(l.sa) },
      { key: 'se', label: 'SE', value: (l) => n(l.se) },
      { key: 'satt', label: 'ATT', value: (l) => n(l.satt) },
    ],
  },
  {
    title: 'Pass',
    columns: [
      { key: 're', label: 'RE', value: (l) => n(l.re) },
      { key: 'ra', label: 'RA', value: (l) => n(l.ra) },
    ],
  },
  { title: 'Def', columns: [{ key: 'dig', label: 'DIG', value: (l) => n(l.dig) }] },
  {
    title: 'Block',
    columns: [
      { key: 'bs', label: 'BS', value: (l) => n(l.bs) },
      { key: 'ba', label: 'BA', value: (l) => n(l.ba) },
      { key: 'be', label: 'BE', value: (l) => n(l.be) },
    ],
  },
  {
    title: 'Gen',
    columns: [
      { key: 'bhe', label: 'BHE', value: (l) => n(l.bhe) },
      { key: 'pts', label: 'PTS', value: (l) => fmtNum(pts(l)), bold: true },
    ],
  },
];
export const COLUMNS = GROUPS.flatMap((g) => g.columns);

export type TeamBox = {
  side: Side;
  rows: { player: Player; line: Line }[];
  teamLine: Line; // stats without a player (team reception errors, etc.)
  totals: Line;
  perSet: { set: number; line: Line }[];
};

export function teamBox(m: Match, g: Game, side: Side, set?: number): TeamBox {
  const maps = set ? g.setLines.get(set)?.[side] : g.lines[side];
  const get = (id: string) => maps?.get(id) ?? emptyLine();
  const rows = m[side].players
    .map((player) => ({ player, line: get(player.id) }))
    .filter(({ line }) => Object.values(line).some((v) => v > 0));
  const teamLine = get('TEAM');
  const totals = sumLines([...rows.map((r) => r.line), teamLine]);
  totals.gp = set ? 1 : g.sets.length + (g.phase.kind !== 'lineup' && g.phase.kind !== 'over' ? 1 : 0);
  const perSet = [...g.setLines.entries()].map(([s, maps]) => ({ set: s, line: sumLines([...maps[side].values()]) }));
  return { side, rows, teamLine, totals, perSet };
}

export function resultLine(m: Match, g: Game) {
  const scores = (w: Side) => g.sets.map((s) => (w === 'home' ? `${s.home}-${s.away}` : `${s.away}-${s.home}`)).join(', ');
  if (g.winner) return `${m[g.winner].name} def. ${m[other(g.winner)].name} ${scores(g.winner)}`;
  return `${m.home.name} ${g.won.home}, ${m.away.name} ${g.won.away}${g.sets.length ? ` (${scores('home')})` : ''} · in progress`;
}

/** Short box score: kills-aces-blocks per player (NCAA manual). */
export function shortBox(m: Match, box: TeamBox) {
  const parts = box.rows
    .filter((r) => r.line.gp > 0)
    .map((r) => `${r.player.name} ${r.line.k}-${r.line.sa}-${fmtNum(r.line.bs + r.line.ba)}`);
  return `${m[box.side].name} (Kills-aces-blocks): ${parts.join('; ')}; Totals ${box.totals.k}-${box.totals.sa}-${fmtNum(teamBlocks(box.totals))}`;
}

/** NCAA statistics accuracy checks. */
export function accuracyChecks(m: Match, home: TeamBox, away: TeamBox) {
  const checks: { label: string; ok: boolean; detail: string }[] = [];
  for (const [a, b] of [[home, away], [away, home]] as const) {
    const A = m[a.side].short;
    const B = m[b.side].short;
    checks.push({ label: `${A} aces = ${B} reception errors`, ok: a.totals.sa === b.totals.re, detail: `${a.totals.sa} / ${b.totals.re}` });
    checks.push({ label: `${A} assists ≤ ${A} kills`, ok: a.totals.ast <= a.totals.k, detail: `${a.totals.ast} / ${a.totals.k}` });
    checks.push({ label: `${A} team blocks ≤ ${B} attack errors`, ok: teamBlocks(a.totals) <= b.totals.e, detail: `${fmtNum(teamBlocks(a.totals))} / ${b.totals.e}` });
  }
  return checks;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function teamTableHtml(m: Match, box: TeamBox) {
  const t = m[box.side];
  const groupRow = GROUPS.map((gr) => `<th colspan="${gr.columns.length}" class="grp">${esc(gr.title.toUpperCase())}</th>`).join('');
  const colRow = COLUMNS.map((c) => `<th>${c.label}</th>`).join('');
  const row = (num: string, name: string, l: Line, cls = '') =>
    `<tr class="${cls}"><td>${esc(num)}</td><td class="name">${esc(name)}</td>${COLUMNS.map((c) => `<td>${c.value(l)}</td>`).join('')}</tr>`;
  const rows = box.rows.map((r) => row(r.player.number, `${r.player.name}${r.player.position ? ` – ${r.player.position}` : ''}`, r.line)).join('');
  const hasTeam = Object.values(box.teamLine).some((v) => v > 0);
  const perSet = box.perSet
    .map((s) => `<tr><td>${s.set}</td><td>${s.line.k}</td><td>${s.line.e}</td><td>${s.line.ta}</td><td>${fmtPct(hitPct(s.line))}</td></tr>`)
    .join('');
  return `
<table class="box">
  <tr><th colspan="2" class="team" style="background:${t.color}">${esc(t.name.toUpperCase())}</th>${groupRow}</tr>
  <tr><th>NO.</th><th class="name">PLAYER – POS</th>${colRow}</tr>
  ${rows}
  ${hasTeam ? row('', 'Team', box.teamLine) : ''}
  ${row('', 'TEAM TOTALS', box.totals, 'tot')}
</table>
<div class="under">
  <table class="small"><tr><th colspan="5">TEAM ATTACKS PER SET</th></tr><tr><th>SET</th><th>K</th><th>E</th><th>TA</th><th>PCT</th></tr>${perSet}</table>
  ${passTableHtml(box)}
  <div class="tb">TOTAL TEAM BLOCKS: <b>${fmtNum(teamBlocks(box.totals))}</b></div>
</div>`;
}

export const fmtAvg = (v: number | null) => (v === null ? '-' : v.toFixed(2));

function passTableHtml(box: TeamBox) {
  const rows = box.rows.filter((r) => ratedPasses(r.line) > 0);
  if (!rows.length) return '';
  const row = (num: string, name: string, l: Line, cls = '') =>
    `<tr class="${cls}"><td>${esc(num)}</td><td class="name">${esc(name)}</td><td>${l.p3}</td><td>${l.p2}</td><td>${l.p1}</td><td>${l.p0}</td><td>${ratedPasses(l)}</td><td><b>${fmtAvg(passAvg(l))}</b></td></tr>`;
  return `<table class="small"><tr><th colspan="8">PASS RATING (SERVE RECEIVE)</th></tr><tr><th>NO.</th><th class="name">PLAYER</th><th>3</th><th>2</th><th>1</th><th>0</th><th>ATT</th><th>AVG</th></tr>${rows
    .map((r) => row(r.player.number, r.player.name, r.line))
    .join('')}${row('', 'TEAM', box.totals, 'tot')}</table>`;
}

const STYLE = `
  @page { size: landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; padding: 14px; font-size: 11px; }
  h1 { font-size: 18px; margin: 0 0 2px; letter-spacing: 0.5px; }
  .sub { color: #333; margin-bottom: 10px; }
  .top { display: flex; gap: 24px; align-items: flex-start; margin-bottom: 12px; }
  table { border-collapse: collapse; }
  th, td { border: 1px solid #111; padding: 3px 5px; text-align: center; }
  th { font-size: 9.5px; background: #f0f0f0; }
  td.name, th.name { text-align: left; white-space: nowrap; }
  .box { width: 100%; margin-top: 10px; }
  .box th.grp { background: #d9d9d9; font-size: 10px; letter-spacing: 0.5px; }
  .box th.team { color: #fff; font-size: 11px; text-align: left; }
  .box tr.tot td { font-weight: 700; background: #eee; }
  .under { display: flex; gap: 20px; align-items: flex-start; margin-top: 6px; }
  .small th, .small td { font-size: 9.5px; padding: 2px 6px; }
  .small tr.tot td { font-weight: 700; background: #eee; }
  .tb { padding-top: 4px; }
  h2 { font-size: 12px; margin: 16px 0 4px; }
  .short { font-size: 10.5px; line-height: 1.5; }
  ul { margin: 4px 0; padding-left: 16px; }
  .pbp td { font-size: 9px; padding: 1px 4px; }
  .key { font-size: 8.5px; color: #444; margin-top: 10px; line-height: 1.5; }
  .page { page-break-before: always; }
  .scout { display: flex; gap: 22px; align-items: flex-start; flex-wrap: wrap; }
  .court { border-collapse: collapse; }
  .court td { width: 92px; height: 58px; border: 2px solid #1B5E32; text-align: center; vertical-align: middle; font-size: 10px; }
  .court td b { display: block; font-size: 15px; }
  .court .net td { height: 14px; border: none; border-bottom: 4px solid #333; font-size: 8px; font-weight: 700; letter-spacing: 2px; }
  .keypts { margin: 6px 0 10px; padding: 8px 12px 8px 26px; background: #E7F3EB; border-left: 4px solid #1B5E32; font-size: 11.5px; line-height: 1.6; }
  .target { color: #fff; background: #D93636; padding: 0 4px; font-size: 8.5px; font-weight: 700; }
  h1 .tag { font-size: 11px; background: #1B5E32; color: #fff; padding: 2px 8px; vertical-align: middle; margin-left: 8px; letter-spacing: 1px; }
`;

export function reportHtml(m: Match) {
  const g = replay(m);
  const home = teamBox(m, g, 'home');
  const away = teamBox(m, g, 'away');
  const setHead = g.sets.map((s) => `<th>${s.set}</th>`).join('');
  const scoreRow = (side: Side) =>
    `<tr><td class="name">${esc(m[side].name)}</td>${g.sets.map((s) => `<td>${s[side]}</td>`).join('')}<td><b>${g.won[side]}</b></td></tr>`;
  const pbp = g.plays
    .map((p) => ({ p, text: describe(m, p.ev) }))
    .filter((x) => x.text)
    .map(({ p, text }) => `<tr><td>${p.ev.set}</td><td>${p.home}-${p.away}</td><td>${p.point ? m[p.point].short : ''}</td><td class="name">${esc(text!)}</td></tr>`)
    .join('');
  const checks = accuracyChecks(m, home, away)
    .map((c) => `<li>${c.ok ? '✔' : '✖'} ${esc(c.label)} (${c.detail})</li>`)
    .join('');

  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(m.home.name)} vs ${esc(m.away.name)} – Box Score</title>
<style>${STYLE}</style></head><body>
<h1>OFFICIAL VOLLEYBALL BOX SCORE</h1>
<div class="sub"><b>${esc(resultLine(m, g))}</b><br>Site: ${esc(m.site || '-')} · Date: ${esc(m.date)}</div>
<div class="top">
  <table><tr><th class="name">SET SCORES</th>${setHead}<th>SETS</th></tr>${scoreRow('home')}${scoreRow('away')}</table>
  <table>
    <tr><th></th><th>${esc(m.home.short)}</th><th>${esc(m.away.short)}</th></tr>
    <tr><td class="name">Side-out %</td><td>${pctStr(g.rally.sideOut.home)}</td><td>${pctStr(g.rally.sideOut.away)}</td></tr>
    <tr><td class="name">Point-scoring %</td><td>${pctStr(g.rally.serve.home)}</td><td>${pctStr(g.rally.serve.away)}</td></tr>
  </table>
</div>
${teamTableHtml(m, home)}
${teamTableHtml(m, away)}
<div class="key">KEY: SP sets played · K kills · E errors · TA total attempts · PCT hitting % = (K − E) / TA · A assists · SA service aces · SE service errors · ATT service attempts · RE reception errors · RA reception attempts · DIG digs · BS block solos · BA block assists · BE blocking errors · BHE ball-handling errors · PTS = K + SA + BS + ½BA · Team blocks = BS + ½BA</div>
<h2>SHORT BOX SCORE</h2>
<div class="short">${esc(resultLine(m, g))}<br>${esc(shortBox(m, home))}<br>${esc(shortBox(m, away))}</div>
<h2>STATISTICS ACCURACY CHECK</h2>
<ul>${checks}</ul>
<div class="page"></div>
<h2>PLAY-BY-PLAY</h2>
<table class="pbp"><tr><th>SET</th><th>SCORE</th><th>PT</th><th class="name">PLAY</th></tr>${pbp}</table>
</body></html>`;
}

export const pctStr = (r: { won: number; of: number }) => (r.of ? `${Math.round((r.won / r.of) * 100)}% (${r.won}/${r.of})` : '-');

export function reportCsv(m: Match) {
  const g = replay(m);
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const lines: string[] = [q(resultLine(m, g))];
  for (const side of ['home', 'away'] as Side[]) {
    const box = teamBox(m, g, side);
    lines.push('', q(m[side].name));
    lines.push([q('No.'), q('Player'), ...COLUMNS.map((c) => q(c.label))].join(','));
    for (const r of box.rows) lines.push([q(r.player.number), q(r.player.name), ...COLUMNS.map((c) => q(c.value(r.line)))].join(','));
    lines.push([q(''), q('TEAM TOTALS'), ...COLUMNS.map((c) => q(c.value(box.totals)))].join(','));
  }
  return lines.join('\n') + '\n';
}

/** My team's side in this match (older matches: home). */
export const ourSide = (m: Match): Side => m.us ?? 'home';

const shade = (n: number, total: number) => (total ? `background: rgba(27, 94, 50, ${(0.08 + 0.55 * (n / total)).toFixed(2)})` : '');

function attackCourtHtml(sc: Scout) {
  const total = ATTACK_ZONES.reduce((n, z) => n + sc.attack.zones[z].ta, 0);
  const td = (z: string, colspan = 1) => {
    const c = sc.attack.zones[z];
    return `<td colspan="${colspan}" style="${shade(c.ta, total)}"><b>${share(c.ta, total)}</b>${esc(ATTACK_ZONE_LABEL[z])}<br>${c.k} K · ${c.e} E · ${c.ta} TA · ${cellPct(c)}</td>`;
  };
  return `<table class="court"><tr class="net"><td colspan="3">NET</td></tr><tr>${td('4')}${td('3')}${td('2')}</tr><tr>${td('B', 3)}</tr></table>
  ${sc.attack.untagged ? `<div class="key">${sc.attack.untagged} attack(s) without a zone.</div>` : ''}`;
}

function attackersHtml(sc: Scout) {
  if (!sc.attackers.length) return '<p>No attacks recorded.</p>';
  const rows = sc.attackers
    .map(
      (a) =>
        `<tr><td>${esc(a.player.number)}</td><td class="name">${esc(a.player.name)}</td>${ATTACK_ZONES.map((z) => `<td>${a.zones[z].ta ? `${a.zones[z].k}/${a.zones[z].ta}` : '-'}</td>`).join('')}<td><b>${a.total.k}</b></td><td>${a.total.e}</td><td>${a.total.ta}</td><td><b>${cellPct(a.total)}</b></td></tr>`,
    )
    .join('');
  return `<table class="small"><tr><th colspan="10">ATTACKERS BY ZONE (kills / attempts)</th></tr><tr><th>NO.</th><th class="name">PLAYER</th><th>Z4</th><th>Z3</th><th>Z2</th><th>BACK</th><th>K</th><th>E</th><th>TA</th><th>PCT</th></tr>${rows}</table>`;
}

/** Where a team's serves landed on the receiving court (4 3 2 at the net, 5 6 1 at the back). */
function serveCourtHtml(sc: Scout) {
  const t = sc.serveZonesTotal;
  const td = (z: string) => {
    const c = sc.serveZones[z];
    return `<td style="${shade(c.n, t)}"><b>${share(c.n, t)}</b>Zone ${z} · ${c.n} serve${c.n === 1 ? '' : 's'}${c.aces ? `<br>${c.aces} ace${c.aces > 1 ? 's' : ''}` : ''}</td>`;
  };
  if (!t) return '<p>No serve zones recorded yet (they come from the receiving team’s passes).</p>';
  return `<table class="court"><tr class="net"><td colspan="3">NET</td></tr><tr>${td('4')}${td('3')}${td('2')}</tr><tr>${td('5')}${td('6')}${td('1')}</tr></table>`;
}

function serversHtml(sc: Scout) {
  if (!sc.servers.length) return '';
  const rows = sc.servers
    .map((s) => {
      const fav = Object.entries(s.zones).sort((a, b) => b[1] - a[1])[0];
      return `<tr><td>${esc(s.player.number)}</td><td class="name">${esc(s.player.name)}</td><td>${s.att}</td><td><b>${s.aces}</b></td><td>${s.errors}</td><td>${share(s.att - s.errors, s.att)}</td><td>${fav ? `Zone ${fav[0]} (${fav[1]})` : '-'}</td></tr>`;
    })
    .join('');
  return `<table class="small"><tr><th colspan="7">SERVERS</th></tr><tr><th>NO.</th><th class="name">PLAYER</th><th>ATT</th><th>ACES</th><th>ERR</th><th>IN%</th><th>MOST SERVED TO</th></tr>${rows}</table>`;
}

/** A team's passers under the opponent's serve, weakest first. */
function passersHtml(sc: Scout, markTargets: boolean) {
  if (!sc.passers.length) return '<p>No rated passes yet.</p>';
  const rows = sc.passers
    .map((p, i) => {
      const target = markTargets && i < 2 && p.bad > 0 ? ' <span class="target">SERVE HER</span>' : '';
      return `<tr><td>${esc(p.player.number)}</td><td class="name">${esc(p.player.name)}${target}</td><td>${p.line.p3}</td><td>${p.line.p2}</td><td>${p.line.p1}</td><td><b>${p.line.p0}</b></td><td>${ratedPasses(p.line)}</td><td>${Math.round(p.badPct * 100)}%</td><td><b>${fmtAvg(passAvg(p.line))}</b></td></tr>`;
    })
    .join('');
  return `<table class="small"><tr><th colspan="9">RECEPTION UNDER SERVE (weakest first)</th></tr><tr><th>NO.</th><th class="name">PLAYER</th><th>3</th><th>2</th><th>1</th><th>0 (ERR)</th><th>ATT</th><th>POOR+ERR</th><th>AVG</th></tr>${rows}</table>`;
}

/**
 * Two printable reports:
 *  - 'us': my team's individual statistics (box score, passing, attack zones, serving).
 *  - 'opp': opponent scouting (where they attack from, where they serve, who to serve, their box score).
 */
export function teamReportHtml(m: Match, kind: 'us' | 'opp') {
  const g = replay(m);
  const us = ourSide(m);
  const side = kind === 'us' ? us : other(us);
  const sc = scout(m, g, side);
  const box = teamBox(m, g, side);
  const team = m[side];
  const setRow = (sd: Side) => `<tr><td class="name">${esc(m[sd].name)}</td>${g.sets.map((st) => `<td>${st[sd]}</td>`).join('')}<td><b>${g.won[sd]}</b></td></tr>`;
  const head = `
<h1>${kind === 'us' ? 'TEAM REPORT' : 'OPPONENT SCOUTING REPORT'} · ${esc(team.name.toUpperCase())}<span class="tag">${kind === 'us' ? 'OUR TEAM' : 'OPPONENT'}</span></h1>
<div class="sub"><b>${esc(resultLine(m, g))}</b><br>Site: ${esc(m.site || '-')} · Date: ${esc(m.date)}</div>
<div class="top">
  <table><tr><th class="name">SET SCORES</th>${g.sets.map((st) => `<th>${st.set}</th>`).join('')}<th>SETS</th></tr>${setRow('home')}${setRow('away')}</table>
  <table>
    <tr><th></th><th>${esc(team.short)}</th></tr>
    <tr><td class="name">Hitting %</td><td>${fmtPct(hitPct(box.totals))}</td></tr>
    <tr><td class="name">Side-out %</td><td>${pctStr(g.rally.sideOut[side])}</td></tr>
    <tr><td class="name">Point-scoring %</td><td>${pctStr(g.rally.serve[side])}</td></tr>
    <tr><td class="name">Pass rating</td><td>${fmtAvg(passAvg(box.totals))}</td></tr>
  </table>
</div>
<h2>KEY POINTS</h2>
<ul class="keypts">${keyPoints(m, sc)
    .map((k) => `<li>${esc(k)}</li>`)
    .join('')}</ul>`;

  const attack = `
<h2>${kind === 'us' ? 'OUR ATTACK' : 'THEIR ATTACK'}: WHERE THE BALL IS HIT FROM</h2>
<div class="scout">${attackCourtHtml(sc)}${attackersHtml(sc)}</div>`;
  const serve = `
<h2>${kind === 'us' ? 'OUR SERVE' : 'THEIR SERVE'}: WHERE IT LANDS ON ${kind === 'us' ? 'THE OPPONENT’S' : 'OUR'} COURT</h2>
<div class="scout">${serveCourtHtml(sc)}${serversHtml(sc)}</div>`;
  const receive = `
<h2>${kind === 'us' ? 'OUR RECEPTION' : 'THEIR RECEPTION UNDER OUR SERVE: WHO TO SERVE'}</h2>
${passersHtml(sc, kind === 'opp')}`;

  const body =
    kind === 'us'
      ? `${head}<h2>INDIVIDUAL STATISTICS</h2>${teamTableHtml(m, box)}${KEY}<div class="page"></div>${attack}${serve}${receive}`
      : `${head}${attack}${serve}${receive}<div class="page"></div><h2>THEIR BOX SCORE</h2>${teamTableHtml(m, box)}${KEY}`;

  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(team.name)} – ${kind === 'us' ? 'Team report' : 'Scouting report'}</title><style>${STYLE}</style></head><body>${body}</body></html>`;
}

const KEY =
  '<div class="key">KEY: SP sets played · K kills · E errors · TA total attempts · PCT hitting % = (K − E) / TA · A assists · SA service aces · SE service errors · ATT service attempts · RE reception errors · RA reception attempts · DIG digs · BS block solos · BA block assists · BE blocking errors · BHE ball-handling errors · PTS = K + SA + BS + ½BA · Pass rating 3 perfect, 2 good, 1 poor, 0 error · Zones: 4 left, 3 middle, 2 right front row; serve zones 1-6 on the receiving court.</div>';
