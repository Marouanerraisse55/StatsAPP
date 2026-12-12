import * as Print from 'expo-print';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Platform, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Btn, Card, Label, Segmented } from '@/components/ui';
import { describe, fmtNum, fmtPct, hitPct, passAvg, ratedPasses, replay, teamBlocks, type Game, type Line } from '@/lib/engine';
import { accuracyChecks, COLUMNS, fmtAvg, GROUPS, ourSide, pctStr, reportCsv, reportHtml, resultLine, teamBox, teamReportHtml, type TeamBox } from '@/lib/report';
import { ATTACK_ZONE_LABEL, ATTACK_ZONES, cellPct, keyPoints, scout, share } from '@/lib/scout';
import { useMatch } from '@/lib/store';
import { colors, radius } from '@/lib/theme';
import type { Match, Side } from '@/lib/types';

const NUM_W = 36;
const COL_W = 42;

export default function Report() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const match = useMatch(id);
  const [set, setSet] = useState(0);
  const [busy, setBusy] = useState(false);
  const [showPbp, setShowPbp] = useState(false);

  if (!match) return <Text style={{ padding: 24 }}>Match not found.</Text>;

  const g = replay(match);
  const setNumbers = [...g.setLines.keys()];
  const home = teamBox(match, g, 'home', set || undefined);
  const away = teamBox(match, g, 'away', set || undefined);
  const full = { home: teamBox(match, g, 'home'), away: teamBox(match, g, 'away') };

  const exportPdf = async (kind: 'full' | 'us' | 'opp' = 'full') => {
    setBusy(true);
    try {
      const html = kind === 'full' ? reportHtml(match) : teamReportHtml(match, kind);
      if (Platform.OS === 'web') {
        const w = window.open('', '_blank');
        if (w) {
          w.document.write(html);
          w.document.close();
          w.focus();
          setTimeout(() => w.print(), 300);
        }
      } else {
        const { uri } = await Print.printToFileAsync({ html, width: 842, height: 595 });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Share box score' });
        } else {
          await Print.printAsync({ uri });
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    const csv = reportCsv(match);
    if (Platform.OS === 'web') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = `${match.date}-${match.home.short}-vs-${match.away.short}.csv`;
      a.click();
    } else {
      await Share.share({ message: csv, title: `${match.home.name} vs ${match.away.name}` });
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: `${match.home.short} vs ${match.away.short} · box score` }} />

      <Card style={{ gap: 8 }}>
        <Text style={styles.title}>OFFICIAL VOLLEYBALL BOX SCORE</Text>
        <Text style={styles.result}>{resultLine(match, g)}</Text>
        <Text style={{ color: colors.inkMuted }}>
          Site: {match.site || '-'} · Date: {match.date}
        </Text>
        <SetScores match={match} g={g} />
      </Card>

      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Btn label="Print our team report" icon="print" onPress={() => exportPdf('us')} disabled={busy} style={{ flex: 1, minWidth: 200 }} />
        <Btn label="Print opponent report" icon="print" onPress={() => exportPdf('opp')} disabled={busy} style={{ flex: 1, minWidth: 200 }} />
        <Btn label="Full box score" icon="document-text" variant="outline" onPress={() => exportPdf('full')} disabled={busy} style={{ flex: 1, minWidth: 160 }} />
        <Btn label="Export CSV" icon="grid" variant="outline" onPress={exportCsv} style={{ flex: 1, minWidth: 140 }} />
      </View>

      {setNumbers.length > 1 && (
        <Segmented value={set} onChange={setSet} options={[{ value: 0, label: 'Match' }, ...setNumbers.map((n) => ({ value: n, label: `Set ${n}` }))]} />
      )}

      <View style={styles.row2}>
        {[ourSide(match), ourSide(match) === 'home' ? ('away' as const) : ('home' as const)].map((sd) => (
          <Tendencies key={sd} match={match} g={g} side={sd} isUs={sd === ourSide(match)} />
        ))}
      </View>

      <BoxTable match={match} box={home} />
      <BoxTable match={match} box={away} />

      <View style={styles.row2}>
        {[home, away].map((b) => (
          <PassTable key={b.side} match={match} box={b} />
        ))}
      </View>

      <View style={styles.row2}>
        <Card style={styles.half}>
          <Label>Team attacks per set</Label>
          <PerSet match={match} a={full.home} b={full.away} />
        </Card>
        <Card style={styles.half}>
          <Label>Team summary</Label>
          {(
            [
              ['Hitting %', (b: TeamBox) => fmtPct(hitPct(b.totals))],
              ['Team blocks', (b: TeamBox) => fmtNum(teamBlocks(b.totals))],
              ['Side-out %', (b: TeamBox) => pctStr(g.rally.sideOut[b.side])],
              ['Point-scoring %', (b: TeamBox) => pctStr(g.rally.serve[b.side])],
              ['Aces / service errors', (b: TeamBox) => `${b.totals.sa} / ${b.totals.se}`],
              ['Pass rating (3-2-1-0)', (b: TeamBox) => fmtAvg(passAvg(b.totals))],
              ['Digs', (b: TeamBox) => String(b.totals.dig)],
            ] as const
          ).map(([label, f]) => (
            <View key={label} style={styles.sumRow}>
              <Text style={styles.sumLabel}>{label}</Text>
              <Text style={styles.sumVal}>{f(full.home)}</Text>
              <Text style={styles.sumVal}>{f(full.away)}</Text>
            </View>
          ))}
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel} />
            <Text style={[styles.sumVal, { color: colors.inkMuted }]}>{match.home.short}</Text>
            <Text style={[styles.sumVal, { color: colors.inkMuted }]}>{match.away.short}</Text>
          </View>
        </Card>
      </View>

      <Card>
        <Label>Statistics accuracy check (NCAA)</Label>
        {accuracyChecks(match, full.home, full.away).map((c) => (
          <Text key={c.label} style={{ color: c.ok ? colors.brand : colors.bad }}>
            {c.ok ? '✔' : '✖'} {c.label} ({c.detail})
          </Text>
        ))}
      </Card>

      <Btn label={showPbp ? 'Hide play-by-play' : 'Show play-by-play'} icon="list" variant="outline" onPress={() => setShowPbp(!showPbp)} />
      {showPbp && (
        <Card style={{ gap: 3 }}>
          {g.plays
            .map((p) => ({ p, text: describe(match, p.ev) }))
            .filter((x) => x.text && (!set || x.p.ev.set === set))
            .map(({ p, text }) => (
              <View key={p.ev.id} style={{ flexDirection: 'row', gap: 10 }}>
                <Text style={{ width: 70, color: colors.inkMuted, fontWeight: '700', fontSize: 12 }}>
                  S{p.ev.set} {p.home}-{p.away}
                </Text>
                <Text style={{ flex: 1, fontSize: 13, color: colors.ink, fontWeight: p.point ? '700' : '400' }}>{text}</Text>
              </View>
            ))}
        </Card>
      )}
    </ScrollView>
  );
}

function Tendencies({ match, g, side, isUs }: { match: Match; g: Game; side: Side; isUs: boolean }) {
  const sc = scout(match, g, side);
  const total = ATTACK_ZONES.reduce((n, z) => n + sc.attack.zones[z].ta, 0);
  const box = (label: string, value: string, sub: string, n: number, t: number) => (
    <View style={[styles.zoneBox, { backgroundColor: t ? `rgba(27, 94, 50, ${(0.08 + 0.55 * (n / t)).toFixed(2)})` : colors.light }]}>
      <Text style={styles.zoneBig}>{value}</Text>
      <Text style={styles.zoneSmall}>{label}</Text>
      <Text style={styles.zoneSmall}>{sub}</Text>
    </View>
  );
  return (
    <Card style={styles.half}>
      <Label>
        {isUs ? 'Our team' : 'Opponent'} · {match[side].name}
      </Label>
      {keyPoints(match, sc).map((k) => (
        <Text key={k} style={{ color: colors.ink }}>
          • {k}
        </Text>
      ))}
      <Text style={styles.subHead}>Attack zones</Text>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {(['4', '3', '2'] as const).map((z) => {
          const c = sc.attack.zones[z];
          return <View key={z} style={{ flex: 1 }}>{box(ATTACK_ZONE_LABEL[z], share(c.ta, total), `${c.k}K ${c.e}E ${c.ta}TA ${cellPct(c)}`, c.ta, total)}</View>;
        })}
      </View>
      {box(ATTACK_ZONE_LABEL.B, share(sc.attack.zones.B.ta, total), `${sc.attack.zones.B.k}K ${sc.attack.zones.B.e}E ${sc.attack.zones.B.ta}TA`, sc.attack.zones.B.ta, total)}
      <Text style={styles.subHead}>Serve targets (receiving court, net on top)</Text>
      {[['4', '3', '2'], ['5', '6', '1']].map((row, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 4 }}>
          {row.map((z) => {
            const c = sc.serveZones[z];
            return (
              <View key={z} style={{ flex: 1 }}>
                {box(`Zone ${z}`, share(c.n, sc.serveZonesTotal), `${c.n} serves${c.aces ? ` · ${c.aces} aces` : ''}`, c.n, sc.serveZonesTotal)}
              </View>
            );
          })}
        </View>
      ))}
      <Text style={styles.subHead}>{isUs ? 'Our reception' : 'Who to serve (weakest passers)'}</Text>
      {sc.passers.slice(0, 4).map((p) => (
        <Text key={p.player.id} style={{ color: colors.ink }}>
          #{p.player.number || '–'} {p.player.name}: {p.line.p0} errors, {p.line.p1} poor of {ratedPasses(p.line)} · avg {fmtAvg(passAvg(p.line))}
        </Text>
      ))}
      {sc.passers.length === 0 && <Text style={{ color: colors.inkMuted }}>No rated passes yet.</Text>}
    </Card>
  );
}

function PassTable({ match, box }: { match: Match; box: TeamBox }) {
  const rows = box.rows.filter((r) => ratedPasses(r.line) > 0);
  const line = (key: string, num: string, name: string, l: Line, total = false) => (
    <View key={key} style={[styles.psRow, total && { backgroundColor: '#EEF2EF' }]}>
      <Text style={[styles.psCell, { flex: 0.6 }]}>{num}</Text>
      <Text numberOfLines={1} style={[styles.psCell, { flex: 3, textAlign: 'left', fontWeight: total ? '800' : '600' }]}>
        {name}
      </Text>
      {[l.p3, l.p2, l.p1, l.p0, ratedPasses(l)].map((v, i) => (
        <Text key={i} style={styles.psCell}>
          {v}
        </Text>
      ))}
      <Text style={[styles.psCell, { fontWeight: '800' }]}>{fmtAvg(passAvg(l))}</Text>
    </View>
  );
  return (
    <Card style={styles.half}>
      <Label>Pass rating · {match[box.side].name}</Label>
      <View style={styles.psRow}>
        {['No.', 'Player', '3', '2', '1', '0', 'Att', 'Avg'].map((h, i) => (
          <Text key={h} style={[styles.psCell, styles.psHead, i === 0 && { flex: 0.6 }, i === 1 && { flex: 3, textAlign: 'left' }]}>
            {h}
          </Text>
        ))}
      </View>
      {rows.length === 0 && <Text style={{ color: colors.inkMuted }}>No rated passes yet.</Text>}
      {rows.map((r) => line(r.player.id, r.player.number, r.player.name, r.line))}
      {rows.length > 0 && line('team', '', 'TEAM', box.totals, true)}
    </Card>
  );
}

function SetScores({ match, g }: { match: Match; g: Game }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      <View>
        {(['home', 'away'] as Side[]).map((s) => (
          <View key={s} style={styles.ssRow}>
            <View style={[styles.ssTag, { backgroundColor: match[s].color }]}>
              <Text style={{ color: colors.white, fontWeight: '900', fontSize: 12 }}>{match[s].short}</Text>
            </View>
            {g.sets.map((set) => (
              <Text key={set.set} style={[styles.ssCell, set.winner === s && { fontWeight: '900', color: colors.ink }]}>
                {set[s]}
              </Text>
            ))}
            <Text style={[styles.ssCell, { fontWeight: '900', color: colors.ink }]}>{g.won[s]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function PerSet({ match, a, b }: { match: Match; a: TeamBox; b: TeamBox }) {
  return (
    <View>
      <View style={styles.psRow}>
        {['Set', 'Team', 'K', 'E', 'TA', 'PCT'].map((h) => (
          <Text key={h} style={[styles.psCell, styles.psHead]}>
            {h}
          </Text>
        ))}
      </View>
      {a.perSet.flatMap((s, i) =>
        [a, b].map((box) => {
          const l = box.side === a.side ? s.line : b.perSet[i]?.line;
          if (!l) return null;
          return (
            <View key={`${s.set}-${box.side}`} style={styles.psRow}>
              <Text style={styles.psCell}>{s.set}</Text>
              <Text style={[styles.psCell, { fontWeight: '800' }]}>{match[box.side].short}</Text>
              <Text style={styles.psCell}>{l.k}</Text>
              <Text style={styles.psCell}>{l.e}</Text>
              <Text style={styles.psCell}>{l.ta}</Text>
              <Text style={[styles.psCell, { fontWeight: '800' }]}>{fmtPct(hitPct(l))}</Text>
            </View>
          );
        }),
      )}
    </View>
  );
}

function BoxTable({ match, box }: { match: Match; box: TeamBox }) {
  const team = match[box.side];
  const nameW = useWindowDimensions().width < 700 ? 118 : 190;
  const hasTeam = Object.values(box.teamLine).some((v) => v > 0);
  const rows = [
    ...box.rows.map((r) => ({ key: r.player.id, num: r.player.number, name: `${r.player.name} – ${r.player.position}`, line: r.line, total: false })),
    ...(hasTeam ? [{ key: 'team', num: '', name: 'Team', line: box.teamLine, total: false }] : []),
    { key: 'tot', num: '', name: 'TEAM TOTALS', line: box.totals, total: true },
  ];
  return (
    <View style={styles.table}>
      <View style={{ width: nameW + NUM_W }}>
        <View style={[styles.tr, styles.group, { backgroundColor: team.color }]}>
          <Text numberOfLines={1} style={[styles.groupText, { textAlign: 'left', paddingLeft: 8 }]}>
            {team.name.toUpperCase()}
          </Text>
        </View>
        <View style={[styles.tr, styles.thead]}>
          <Text style={[styles.th, { width: NUM_W }]}>NO.</Text>
          <Text style={[styles.th, { width: nameW, textAlign: 'left' }]}>PLAYER – POS</Text>
        </View>
        {rows.map((r) => (
          <View key={r.key} style={[styles.tr, r.total && styles.total]}>
            <Text style={[styles.td, { width: NUM_W }]}>{r.num}</Text>
            <Text numberOfLines={1} style={[styles.td, { width: nameW, textAlign: 'left', fontWeight: r.total ? '800' : '600' }]}>
              {r.name}
            </Text>
          </View>
        ))}
      </View>
      <ScrollView horizontal>
        <View>
          <View style={[styles.tr, styles.group]}>
            {GROUPS.map((gr, i) => (
              <Text key={i} style={[styles.groupText, { width: gr.columns.length * COL_W }]}>
                {gr.title.toUpperCase()}
              </Text>
            ))}
          </View>
          <View style={[styles.tr, styles.thead]}>
            {COLUMNS.map((c) => (
              <Text key={c.key} style={[styles.th, { width: COL_W }]}>
                {c.label}
              </Text>
            ))}
          </View>
          {rows.map((r) => (
            <View key={r.key} style={[styles.tr, r.total && styles.total]}>
              {COLUMNS.map((c) => (
                <Text key={c.key} style={[styles.td, { width: COL_W, fontWeight: r.total || c.bold ? '800' : '500' }]}>
                  {c.value(r.line)}
                </Text>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, maxWidth: 1200, width: '100%', alignSelf: 'center', paddingBottom: 48 },
  title: { fontSize: 20, fontWeight: '900', letterSpacing: 0.3, color: colors.ink },
  result: { fontWeight: '800', color: colors.brand, fontSize: 15 },
  ssRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  ssTag: { width: 48, height: 26, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  ssCell: { width: 34, textAlign: 'center', color: colors.inkMuted, fontSize: 15, fontVariant: ['tabular-nums'] },
  table: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  tr: { flexDirection: 'row', height: 32, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.border },
  group: { height: 26, backgroundColor: '#2F3A33', borderBottomWidth: 0 },
  groupText: { color: colors.white, fontWeight: '800', fontSize: 10, letterSpacing: 0.6, textAlign: 'center' },
  thead: { backgroundColor: '#EEF2EF' },
  th: { fontSize: 10, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  td: { fontSize: 13, color: colors.ink, textAlign: 'center', fontVariant: ['tabular-nums'] },
  total: { backgroundColor: '#EEF2EF' },
  row2: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  half: { flexGrow: 1, flexBasis: 360 },
  psRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 4 },
  psCell: { flex: 1, textAlign: 'center', color: colors.ink, fontVariant: ['tabular-nums'] },
  psHead: { fontWeight: '800', fontSize: 11, color: colors.inkMuted },
  subHead: { fontWeight: '800', color: colors.inkMuted, fontSize: 12, marginTop: 4 },
  zoneBox: { padding: 6, alignItems: 'center', borderWidth: 1, borderColor: colors.border, marginBottom: 4 },
  zoneBig: { fontSize: 18, fontWeight: '900', color: colors.ink },
  zoneSmall: { fontSize: 10, color: colors.ink, textAlign: 'center' },
  sumRow: { flexDirection: 'row', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: colors.border },
  sumLabel: { flex: 1.6, color: colors.inkMuted, fontWeight: '600' },
  sumVal: { flex: 1, textAlign: 'center', fontWeight: '700', color: colors.ink },
});
