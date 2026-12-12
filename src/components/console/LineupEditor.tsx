import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { liberosOf } from '@/lib/engine';
import { colors, onColor, radius, type Press } from '@/lib/theme';
import { other, type Lineup, type Match, type Side } from '@/lib/types';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/**
 * Court slots, filled row by row in click order (top-left first), as in LiveStats.
 * Each slot is a real court position, so the lineup appears exactly as the players stand.
 * Left team faces right: back column V VI I, front column (at the net) IV III II.
 */
export const SLOT_ORDER: Record<'left' | 'right', number[]> = {
  left: [4, 3, 5, 2, 0, 1], // rows: [V, IV] [VI, III] [I, II]
  right: [1, 0, 2, 5, 3, 4], // rows: [II, I] [III, VI] [IV, V]
};

type Draft = { positions: string[]; liberos: string[] };
const empty = (): Draft => ({ positions: ['', '', '', '', '', ''], liberos: [] });

export function LineupEditor({
  match,
  setNo,
  left,
  previous,
  defaultFirst,
  onCancel,
  onConfirm,
}: {
  match: Match;
  setNo: number;
  left: Side;
  previous: Record<Side, Lineup> | null;
  defaultFirst: Side;
  onCancel: () => void;
  onConfirm: (first: Side, lineups: Record<Side, Lineup>) => void;
}) {
  const right = other(left);
  const [draft, setDraft] = useState<Record<Side, Draft>>(() => ({
    home: previous ? { positions: [...previous.home.positions], liberos: liberosOf(previous.home) } : empty(),
    away: previous ? { positions: [...previous.away.positions], liberos: liberosOf(previous.away) } : empty(),
  }));
  const [first, setFirst] = useState<Side>(defaultFirst);

  const complete = (['home', 'away'] as Side[]).every((s) => draft[s].positions.every(Boolean));

  const add = (side: Side, pid: string, order: number[]) =>
    setDraft((d) => {
      const t = d[side];
      const next = order.find((pos) => !t.positions[pos]);
      if (next !== undefined) {
        const positions = [...t.positions];
        positions[next] = pid;
        return { ...d, [side]: { ...t, positions } };
      }
      if (t.liberos.length < 2) return { ...d, [side]: { ...t, liberos: [...t.liberos, pid] } };
      return d;
    });

  const remove = (side: Side, pid: string) =>
    setDraft((d) => {
      const t = d[side];
      return { ...d, [side]: { positions: t.positions.map((p) => (p === pid ? '' : p)), liberos: t.liberos.filter((l) => l !== pid) } };
    });

  const roster = (side: Side, order: number[]) => {
    const team = match[side];
    const used = new Set([...draft[side].positions, ...draft[side].liberos]);
    const cells = [...team.players];
    if (cells.length % 2) cells.push(undefined as never);
    return (
      <View style={{ gap: 10 }}>
        <View style={styles.roster}>
          {cells.map((p, i) =>
            !p || used.has(p.id) ? (
              <View key={p?.id ?? `empty-${i}`} style={[styles.cell, styles.cellEmpty]} />
            ) : (
              <Pressable key={p.id} testID={`roster-${side}-${p.number}`} onPress={() => add(side, p.id, order)} style={({ hovered }: Press) => [styles.cell, tint(team.color, side === left), hovered && { opacity: 0.8 }]}>
                <Text style={[styles.cellNum, { color: side === left ? colors.text : onColor(team.color) }]}>{p.number || initials(p.name)}</Text>
              </Pressable>
            ),
          )}
        </View>
        <Pressable onPress={() => setDraft((d) => ({ ...d, [side]: empty() }))} style={styles.reset}>
          <Text style={styles.resetText}>RESET</Text>
        </Pressable>
      </View>
    );
  };

  const court = (side: Side, order: number[]) => {
    const team = match[side];
    const byId = new Map(team.players.map((p) => [p.id, p]));
    const t = draft[side];
    const slot = (pid: string, key: string, label: string) => {
      const p = pid ? byId.get(pid) : undefined;
      return p ? (
        <Pressable key={key} onPress={() => remove(side, pid)} style={[styles.slot, tint(team.color, side === left)]}>
          <Text style={[styles.slotNum, { color: side === left ? colors.text : onColor(team.color) }]}>{p.number || initials(p.name)}</Text>
          <Text style={[styles.slotPos, { color: side === left ? colors.muted : onColor(team.color) }]}>{label}</Text>
        </Pressable>
      ) : (
        <View key={key} style={[styles.slot, styles.slotEmpty]}>
          <Text style={[styles.slotPos, { color: colors.white }]}>{label}</Text>
        </View>
      );
    };
    return (
      <View style={{ alignItems: 'center', gap: 14 }}>
        <View style={styles.slots}>{order.map((pos) => slot(t.positions[pos], `p${pos}`, ROMAN[pos]))}</View>
        {t.positions.every(Boolean) && (
          <>
            <Text style={styles.liberoTitle}>LIBEROS</Text>
            <View style={{ flexDirection: 'row', gap: 14 }}>{[0, 1].map((i) => slot(t.liberos[i] ?? '', `l${i}`, 'L'))}</View>
          </>
        )}
      </View>
    );
  };

  return (
    <View style={styles.wrap}>
      {roster(left, SLOT_ORDER.left)}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text style={styles.title}>SET {setNo} LINEUP</Text>
        <View style={styles.serveRow}>
          <Text style={styles.serveLabel}>SERVING FIRST</Text>
          {([left, right] as Side[]).map((s) => (
            <Pressable key={s} onPress={() => setFirst(s)} style={[styles.serveBtn, first === s && { backgroundColor: colors.brand, borderColor: colors.brand }]}>
              <Text style={[styles.serveText, first === s && { color: colors.white }]}>{match[s].short}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.courts}>
          {court(left, SLOT_ORDER.left)}
          <View style={styles.divider} />
          {court(right, SLOT_ORDER.right)}
        </View>
        <View style={styles.actions}>
          <Pressable onPress={onCancel} style={[styles.action, { backgroundColor: colors.stop }]}>
            <Text style={styles.actionText}>CANCEL</Text>
          </Pressable>
          <Pressable
            disabled={!complete}
            onPress={() => onConfirm(first, draft)}
            style={[styles.action, { backgroundColor: colors.go }, !complete && { opacity: 0.45 }]}>
            <Text style={styles.actionText}>CONFIRM</Text>
          </Pressable>
        </View>
      </View>
      {roster(right, SLOT_ORDER.right)}
    </View>
  );
}

/** Left team in a light tint of its color, right team solid (as in LiveStats). */
export function tint(color: string, light: boolean) {
  return { backgroundColor: light ? `${color}33` : color };
}

export const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 3)
    .toUpperCase();

const CELL = 70;
const styles = StyleSheet.create({
  wrap: { flex: 1, flexDirection: 'row', paddingHorizontal: 18, paddingVertical: 14, gap: 12 },
  roster: { width: CELL * 2 + 18, flexDirection: 'row', flexWrap: 'wrap', gap: 4, padding: 4, borderWidth: 1, borderColor: colors.line },
  cell: { width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' },
  cellEmpty: { backgroundColor: colors.slot },
  cellNum: { fontSize: 30, fontWeight: '900' },
  reset: { backgroundColor: colors.slot, height: 44, alignItems: 'center', justifyContent: 'center' },
  resetText: { color: colors.white, fontWeight: '900', fontSize: 15 },
  title: { fontSize: 30, fontWeight: '800', color: colors.text, marginBottom: 6 },
  serveRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  serveLabel: { fontSize: 12, fontWeight: '800', color: colors.muted, letterSpacing: 0.5 },
  serveBtn: { paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1, borderColor: colors.line },
  serveText: { fontWeight: '800', color: colors.text },
  courts: { flexDirection: 'row', gap: 60, flex: 1, alignItems: 'flex-start', paddingTop: 20 },
  divider: { width: 2, alignSelf: 'stretch', backgroundColor: colors.line },
  slots: { width: CELL * 2 + 30, flexDirection: 'row', flexWrap: 'wrap', gap: 18, rowGap: 16 },
  slot: { width: CELL + 4, height: CELL + 4, alignItems: 'center', justifyContent: 'center' },
  slotEmpty: { backgroundColor: colors.slot },
  slotNum: { fontSize: 36, fontWeight: '900' },
  slotPos: { position: 'absolute', bottom: 3, right: 5, fontSize: 10, fontWeight: '800' },
  liberoTitle: { fontSize: 24, fontWeight: '800', color: colors.muted },
  actions: { flexDirection: 'row', gap: 110, marginTop: 20 },
  action: { width: 180, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  actionText: { color: colors.white, fontWeight: '800', fontSize: 24 },
});
