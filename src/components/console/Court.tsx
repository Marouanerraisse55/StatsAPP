import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type Game } from '@/lib/engine';
import { colors, onColor, radius, type Press } from '@/lib/theme';
import { other, type Match, type Player, type Side } from '@/lib/types';

import { initials, SLOT_ORDER, tint } from './LineupEditor';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

export type TileState = 'normal' | 'selected' | 'dim';

export function Overlay({ text }: { text: string }) {
  return (
    <View style={styles.overlay}>
      <Text style={styles.overlayText}>{text}</Text>
    </View>
  );
}

export function ControlsRow({
  g,
  left,
  disabled,
  onCards,
  onTimeout,
  onChallenge,
}: {
  g: Game;
  left: Side;
  disabled: boolean;
  onCards: () => void;
  onTimeout: () => void;
  onChallenge: () => void;
}) {
  const right = other(left);
  return (
    <View style={[styles.controls, disabled && { opacity: 0.4 }]} pointerEvents={disabled ? 'none' : 'auto'}>
      <GreyBtn label="CARDS" onPress={onCards} />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={styles.count}>{g.teams[left].timeouts}</Text>
        <GreyBtn label="TIMEOUT" onPress={onTimeout} />
        <Text style={styles.count}>{g.teams[right].timeouts}</Text>
      </View>
      <GreyBtn label="CHALLENGE" onPress={onChallenge} />
    </View>
  );
}

function GreyBtn({ label, onPress, style, active }: { label: string; onPress: () => void; style?: object; active?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ hovered, pressed }: Press) => [styles.grey, style, (hovered || active) && { backgroundColor: colors.brandMid }, pressed && { opacity: 0.8 }]}>
      <Text style={styles.greyText}>{label}</Text>
    </Pressable>
  );
}

export function CourtArea({
  match,
  g,
  left,
  locked,
  center,
  tileState,
  benchSelected,
  bheSide,
  onTile,
  onBench,
  onBHE,
  onPoint,
  onReplay,
  onStepBack,
  prompt,
}: {
  match: Match;
  g: Game;
  left: Side;
  locked: boolean; // before the set starts
  center: ReactNode;
  tileState: (side: Side, id: string) => TileState;
  benchSelected: string | null;
  bheSide: Side | null;
  onTile: (side: Side, id: string) => void;
  onBench: (side: Side, id: string) => void;
  onBHE: (side: Side) => void;
  onPoint: (side: Side) => void;
  onReplay: () => void;
  onStepBack: () => void;
  prompt: ReactNode;
}) {
  const right = other(left);
  const live = g.phase.kind !== 'lineup' && g.phase.kind !== 'over';

  const bench = (side: Side) => {
    const t = g.teams[side];
    const players = locked ? [] : match[side].players.filter((p) => !t.positions.includes(p.id));
    return (
      <View style={styles.bench}>
        {players.map((p) => {
          const isLib = t.liberos.includes(p.id);
          const sel = benchSelected === p.id;
          return (
            <Pressable
              key={p.id}
              testID={`bench-${side}-${p.number}`}
              onPress={() => onBench(side, p.id)}
              style={[styles.benchCell, isLib ? { backgroundColor: colors.libero } : tint(match[side].color, side === left), sel && styles.sel]}>
              <Text style={[styles.benchNum, { color: isLib || side === left ? colors.text : onColor(match[side].color) }]}>{p.number || initials(p.name)}</Text>
            </Pressable>
          );
        })}
      </View>
    );
  };

  const sideButtons = (side: Side) => (
    <View style={[styles.sideCol, locked && { opacity: 0.45 }]} pointerEvents={locked ? 'none' : 'auto'}>
      <GreyBtn label="BHE" onPress={() => onBHE(side)} style={styles.sideBtn} active={bheSide === side} />
      <GreyBtn label="POINT" onPress={() => onPoint(side)} style={[styles.sideBtn, styles.pointBtn]} />
    </View>
  );

  const tile = (side: Side, pos: number) => {
    const t = g.teams[side];
    const pid = t.positions[pos];
    const p: Player | undefined = match[side].players.find((x) => x.id === pid);
    if (!p) return <View key={pos} style={styles.tile} />;
    const isLib = t.liberos.includes(pid);
    const st = tileState(side, pid);
    const fg = isLib || side === left ? colors.text : onColor(match[side].color);
    return (
      <Pressable
        key={pos}
        testID={`tile-${side}-${p.number}`}
        onPress={() => onTile(side, pid)}
        style={({ hovered }: Press) => [
          styles.tile,
          isLib ? { backgroundColor: colors.libero } : tint(match[side].color, side === left),
          st === 'selected' && styles.sel,
          st === 'dim' && { opacity: 0.35 },
          hovered && st !== 'dim' && { transform: [{ scale: 1.04 }] },
        ]}>
        <Text style={[styles.tilePos, { color: fg }]}>{ROMAN[pos]}</Text>
        {live && pos === 0 && g.serving === side && <MaterialCommunityIcons name="volleyball" size={15} color={fg} style={styles.tileBall} />}
        <Text style={[styles.tileNum, { color: fg }]}>{p.number || initials(p.name)}</Text>
        <Text numberOfLines={1} style={[styles.tileName, { color: fg }]}>
          {p.name.split(' ').slice(-1)[0]}
        </Text>
      </Pressable>
    );
  };

  const half = (side: Side, which: 'left' | 'right') => (
    <View style={styles.half}>{SLOT_ORDER[which].map((pos) => tile(side, pos))}</View>
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.row}>
        {bench(left)}
        {sideButtons(left)}
        <View style={styles.courtOuter}>
          <Pressable onPress={onReplay} disabled={!live} style={[styles.replay, !live && { opacity: 0.5 }]}>
            <Text style={styles.replayText}>REPLAY</Text>
          </Pressable>
          <View style={styles.courtInner}>
            <View style={styles.net} />
            <View style={[styles.attackLine, { left: '33%' }]} />
            <View style={[styles.attackLine, { right: '33%' }]} />
            {locked ? (
              <View style={styles.center}>{center}</View>
            ) : (
              <View style={styles.halves}>
                {half(left, 'left')}
                {half(right, 'right')}
              </View>
            )}
          </View>
        </View>
        {sideButtons(right)}
        {bench(right)}
      </View>
      <View style={styles.bottom}>
        <Pressable onPress={onStepBack} style={({ hovered }: Press) => [styles.stepBack, hovered && { backgroundColor: colors.brandSoft }]}>
          <Ionicons name="arrow-back" size={20} color={colors.muted} />
          <Text style={styles.stepText}>STEP BACK</Text>
        </Pressable>
        <View style={styles.prompt}>{prompt}</View>
      </View>
    </View>
  );
}

const TILE = 78;
const styles = StyleSheet.create({
  controls: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: '20%', marginTop: 12, marginBottom: 10 },
  count: { width: 42, height: 38, textAlign: 'center', textAlignVertical: 'center', lineHeight: 36, borderWidth: 1, borderColor: colors.line, fontWeight: '800', color: colors.text },
  grey: { backgroundColor: colors.slot, paddingHorizontal: 18, height: 50, minWidth: 120, alignItems: 'center', justifyContent: 'center' },
  greyText: { color: colors.white, fontWeight: '800', fontSize: 16, letterSpacing: 0.3, textShadowColor: 'rgba(0,0,0,0.25)', textShadowRadius: 2 },
  row: { flexDirection: 'row', gap: 12, paddingHorizontal: 12, minHeight: 520 },
  bench: { width: 152, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', gap: 4, padding: 4 },
  benchCell: { width: 67, height: 56, alignItems: 'center', justifyContent: 'center' },
  benchNum: { fontSize: 24, fontWeight: '900' },
  sideCol: { width: 116, justifyContent: 'space-between' },
  sideBtn: { height: 84, minWidth: 0 },
  pointBtn: { height: 160 },
  courtOuter: { flex: 1, backgroundColor: colors.panel2, padding: 30, paddingTop: 44, alignItems: 'stretch' },
  replay: { position: 'absolute', top: 6, alignSelf: 'center', backgroundColor: colors.panel, paddingHorizontal: 20, paddingVertical: 6 },
  replayText: { color: colors.faint, fontWeight: '800', fontSize: 14 },
  courtInner: { flex: 1, backgroundColor: colors.brandTint, borderWidth: 2, borderColor: colors.white, justifyContent: 'center' },
  net: { position: 'absolute', left: '50%', top: -24, bottom: -24, width: 4, marginLeft: -2, backgroundColor: colors.muted },
  attackLine: { position: 'absolute', top: 0, bottom: 0, width: 0, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: colors.line },
  center: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  halves: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', flex: 1 },
  half: { width: TILE * 2 + 26, flexDirection: 'row', flexWrap: 'wrap', gap: 20, rowGap: 22, justifyContent: 'center' },
  tile: { width: TILE, height: TILE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  sel: { borderWidth: 4, borderColor: colors.libero },
  tilePos: { position: 'absolute', top: 3, left: 5, fontSize: 10, fontWeight: '800', opacity: 0.7 },
  tileBall: { position: 'absolute', top: 3, right: 4 },
  tileNum: { fontSize: 32, fontWeight: '900' },
  tileName: { fontSize: 10, fontWeight: '700', maxWidth: '92%', opacity: 0.85 },
  bottom: { flexDirection: 'row', marginLeft: 12 + 150 + 12 + 116 + 12 + 30, marginRight: 12 + 150 + 12 + 116 + 12 + 30, marginTop: -2, minHeight: 58, borderWidth: 1, borderColor: colors.line },
  stepBack: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, borderRightWidth: 1, borderRightColor: colors.line },
  stepText: { fontWeight: '800', color: colors.muted, fontSize: 16 },
  prompt: { flex: 1, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, padding: 6 },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(40,44,42,0.72)', alignItems: 'center', justifyContent: 'center' },
  overlayText: { color: colors.white, fontSize: 44, fontWeight: '900', fontStyle: 'italic', textAlign: 'center', maxWidth: 760, lineHeight: 54 },
});
