import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { describe, type Game } from '@/lib/engine';
import { deleteEvent, updateMatchInfo } from '@/lib/store';
import { colors, onColor, radius, type Press } from '@/lib/theme';
import { other, type Match, type Side } from '@/lib/types';

// -----------------------------------------------------------------------------
// Menu bar: FILE GAME REPORTS SETTINGS HELP · Quick Print · title
// -----------------------------------------------------------------------------
export type MenuItem = { label: string; onPress: () => void; disabled?: boolean };

export function MenuBar({ menus, onQuickPrint, onClose }: { menus: Record<string, MenuItem[]>; onQuickPrint: () => void; onClose: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <View style={styles.menuBar}>
      {Object.entries(menus).map(([title, items]) => (
        <View key={title}>
          <Pressable onPress={() => setOpen(open === title ? null : title)} style={styles.menuBtn}>
            <Text style={styles.menuText}>{title}</Text>
          </Pressable>
          {open === title && (
            <View style={styles.dropdown}>
              {items.map((it) => (
                <Pressable
                  key={it.label}
                  disabled={it.disabled}
                  onPress={() => {
                    setOpen(null);
                    it.onPress();
                  }}
                  style={({ hovered }: Press) => [styles.dropItem, hovered && { backgroundColor: colors.brandSoft }, it.disabled && { opacity: 0.4 }]}>
                  <Text style={styles.dropText}>{it.label}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ))}
      <View style={{ flex: 1 }} />
      <Pressable onPress={onQuickPrint} style={[styles.menuBtn, { flexDirection: 'row', gap: 8, alignItems: 'center' }]}>
        <Ionicons name="print-outline" size={22} color={colors.white} />
        <Text style={[styles.menuText, { fontSize: 16, fontStyle: 'normal' }]}>Quick Print</Text>
      </Pressable>
      <Text style={styles.appTitle}>AUI LIVESTATS FOR VOLLEYBALL</Text>
      <Pressable onPress={onClose} style={styles.menuBtn} accessibilityLabel="Close">
        <Ionicons name="close" size={24} color={colors.white} />
      </Pressable>
    </View>
  );
}

// -----------------------------------------------------------------------------
// Info row: game message, score status, countdown / set scores, feed toggles
// -----------------------------------------------------------------------------
const MESSAGES = ['No Interruption', 'Warm-up', 'Delayed', 'Medical Timeout', 'Technical Timeout', 'Match Suspended', 'Final'];
const STATUSES = ['Score Correct', 'Score Under Review', 'Score Corrected'];

export function InfoRow({ match, g }: { match: Match; g: Game }) {
  const pregame = match.pregame ?? (match.events.length ? 'done' : 'pending');
  return (
    <View style={styles.infoRow}>
      <View style={{ width: '31%', gap: 10 }}>
        <Picker label="GAME MESSAGE" value={match.gameMessage ?? MESSAGES[0]} options={MESSAGES} onChange={(v) => updateMatchInfo(match.id, { gameMessage: v })} />
        <Picker label="SCORE STATUS" value={match.scoreStatus ?? STATUSES[0]} options={STATUSES} onChange={(v) => updateMatchInfo(match.id, { scoreStatus: v })} />
      </View>
      <View style={{ width: '36%' }}>{pregame === 'pending' ? <Countdown match={match} /> : <SetScores match={match} g={g} />}</View>
      <View style={styles.feeds}>
        <Feed icon="cast" label="WEB CAST OFF" />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Feed icon="swap-horizontal-circle" label="FULL SUB OFF" />
          <Feed icon="television-play" label="TV FEED OFF" />
        </View>
      </View>
    </View>
  );
}

function Feed({ icon, label }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <MaterialCommunityIcons name={icon} size={24} color={colors.faint} />
      <Text style={styles.feedText}>{label}</Text>
    </View>
  );
}

function Picker({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ zIndex: open ? 20 : 1 }}>
      <View style={styles.pickRow}>
        <View style={styles.pickLabel}>
          <Text style={styles.pickLabelText}>{label}</Text>
        </View>
        <Pressable onPress={() => setOpen(!open)} style={styles.pickValue}>
          <Text style={styles.pickValueText}>{value}</Text>
          <Ionicons name="chevron-down" size={14} color={colors.muted} />
        </Pressable>
      </View>
      {open && (
        <View style={[styles.dropdown, { top: 44, left: '38%', right: 0 }]}>
          {options.map((o) => (
            <Pressable
              key={o}
              onPress={() => {
                onChange(o);
                setOpen(false);
              }}
              style={({ hovered }: Press) => [styles.dropItem, hovered && { backgroundColor: colors.brandSoft }]}>
              <Text style={styles.dropText}>{o}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

function Countdown({ match }: { match: Match }) {
  const [secs, setSecs] = useState(600);
  const adj = (d: number) => setSecs((s) => Math.max(0, Math.min(99 * 60, s + d)));
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');
  const arrows = (step: number) => (
    <View style={{ gap: 6 }}>
      <Pressable onPress={() => adj(step)} hitSlop={6}>
        <Ionicons name="caret-up" size={22} color={colors.muted} />
      </Pressable>
      <Pressable onPress={() => adj(-step)} hitSlop={6}>
        <Ionicons name="caret-down" size={22} color={colors.muted} />
      </Pressable>
    </View>
  );
  return (
    <View style={styles.box}>
      <Text style={styles.boxTitle}>PRE-GAME COUNTDOWN</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
        {arrows(60)}
        <Text style={styles.clock}>
          {mm} : {ss}
        </Text>
        {arrows(1)}
        <Pressable onPress={() => updateMatchInfo(match.id, { pregame: 'running', countdownEnd: Date.now() + secs * 1000 })} style={[styles.bigBtn, { backgroundColor: colors.go }]}>
          <Text style={styles.bigBtnText}>START</Text>
        </Pressable>
        <Pressable onPress={() => updateMatchInfo(match.id, { pregame: 'done' })} style={[styles.bigBtn, { backgroundColor: colors.stop }]}>
          <Text style={styles.bigBtnText}>DISMISS</Text>
        </Pressable>
      </View>
    </View>
  );
}

function SetScores({ match, g }: { match: Match; g: Game }) {
  const order: Side[] = ['away', 'home']; // visitors on top, as on the scoresheet
  const cell = (set: number, side: Side) => {
    const done = g.sets.find((s) => s.set === set);
    if (done) return String(done[side]);
    if (set === g.set && g.phase.kind !== 'lineup' && g.phase.kind !== 'over') return String(g.score[side]);
    return '·';
  };
  return (
    <View style={[styles.box, { gap: 4 }]}>
      <View style={styles.ssRow}>
        <Text style={[styles.ssName, styles.boxTitle, { textAlign: 'left' }]}>SET SCORES</Text>
        <Text style={styles.ssWon} />
        {[1, 2, 3, 4, 5].slice(0, match.bestOf).map((n) => (
          <Text key={n} style={[styles.ssCell, styles.boxTitle]}>
            {n}
          </Text>
        ))}
      </View>
      {order.map((side) => (
        <View key={side} style={styles.ssRow}>
          <Text numberOfLines={1} style={styles.ssName}>
            {match[side].name.toUpperCase()}
          </Text>
          <Text style={styles.ssWon}>{g.won[side]}</Text>
          {[1, 2, 3, 4, 5].slice(0, match.bestOf).map((n) => (
            <Text key={n} style={styles.ssCell}>
              {cell(n, side)}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

// -----------------------------------------------------------------------------
// Scoreboard
// -----------------------------------------------------------------------------
export function Scoreboard({ match, g, left, onEndSet }: { match: Match; g: Game; left: Side; onEndSet: () => void }) {
  const right = other(left);
  const live = g.phase.kind !== 'lineup' && g.phase.kind !== 'over';
  const [now, setNow] = useState(() => Date.now());
  const running = match.pregame === 'running' && !!match.countdownEnd;
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 500);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [running]);
  const remaining = running ? Math.max(0, Math.ceil((match.countdownEnd! - now) / 1000 - 0.05)) : 0;
  const showCountdown = running && remaining > 0 && g.set === 0;

  const team = (side: Side, align: 'left' | 'right') => {
    const t = match[side];
    const serving = live && g.serving === side;
    const nameBox = (
      <View style={[styles.sbName, { alignItems: align === 'left' ? 'flex-start' : 'flex-end' }]}>
        <Text numberOfLines={1} style={styles.sbNameText}>
          {t.name.toUpperCase()}
        </Text>
      </View>
    );
    const scoreBox = (
      <View style={styles.sbScoreBox}>
        <Text style={styles.sbScore}>{g.score[side]}</Text>
        <MaterialCommunityIcons name="volleyball" size={22} color={serving ? colors.brand : 'transparent'} style={[styles.sbBall, align === 'left' ? { right: 10 } : { left: 10 }]} />
      </View>
    );
    const strip = <View style={[styles.sbStrip, { backgroundColor: t.color }]} />;
    return (
      <View style={styles.sbTeam}>
        {align === 'left' ? (
          <>
            {strip}
            {nameBox}
            {scoreBox}
          </>
        ) : (
          <>
            {scoreBox}
            {nameBox}
            {strip}
          </>
        )}
      </View>
    );
  };
  const canEnd = g.phase.kind === 'lineup' && g.set > 0;
  return (
    <View style={styles.sb}>
      {team(left, 'left')}
      <View style={styles.sbMid}>
        {showCountdown && (
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>
              COUNTDOWN {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
            </Text>
          </View>
        )}
        <Text style={styles.sbSet}>{g.phase.kind === 'over' ? 'FINAL' : `SET ${canEnd ? g.set : Math.max(g.set, 1)}`}</Text>
        <Pressable disabled={!canEnd} onPress={onEndSet} style={[styles.endSet, canEnd && { backgroundColor: colors.brand }]}>
          <Text style={styles.endSetText}>END SET</Text>
        </Pressable>
      </View>
      {team(right, 'right')}
    </View>
  );
}

// -----------------------------------------------------------------------------
// Action log
// -----------------------------------------------------------------------------
export function ActionLog({ match, g }: { match: Match; g: Game }) {
  const [big, setBig] = useState(false);
  const rows = g.plays
    .map((p) => ({ p, text: describe(match, p.ev) }))
    .filter((x) => x.text)
    .reverse();
  const list = (
    <ScrollView style={styles.logList} contentContainerStyle={{ padding: 6, gap: 2 }}>
      {rows.map(({ p, text }) => (
        <View key={p.ev.id} style={styles.logRow}>
          <Text style={styles.logScore}>
            {p.home}-{p.away}
          </Text>
          <View style={[styles.logDot, { backgroundColor: p.point ? match[p.point].color : 'transparent' }]} />
          <Text style={[styles.logText, p.point && { fontWeight: '700', color: colors.text }]}>{text}</Text>
          <Pressable onPress={() => deleteEvent(match.id, p.ev.id)} hitSlop={6} accessibilityLabel="Delete">
            <Ionicons name="close" size={13} color={colors.faint} />
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
  return (
    <View style={styles.log}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={styles.logTitle}>ACTION LOG</Text>
        <Pressable onPress={() => setBig(true)} style={styles.logExpand}>
          <Ionicons name="expand" size={18} color={colors.muted} />
        </Pressable>
      </View>
      {list}
      <Modal visible={big} transparent animationType="fade" onRequestClose={() => setBig(false)}>
        <View style={styles.modalBack}>
          <View style={[styles.modal, { width: '70%', height: '85%' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[styles.logTitle, { flex: 1 }]}>ACTION LOG</Text>
              <Pressable onPress={() => setBig(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            {list}
          </View>
        </View>
      </Modal>
    </View>
  );
}

// -----------------------------------------------------------------------------
// Choice dialog (cards, timeout, challenge)
// -----------------------------------------------------------------------------
export function Choice({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBack} onPress={onClose}>
        <Pressable style={styles.modal} onPress={() => {}}>
          <Text style={styles.modalTitle}>{title}</Text>
          {children}
          <Pressable onPress={onClose} style={[styles.bigBtn, { backgroundColor: colors.stop, alignSelf: 'center', marginTop: 8 }]}>
            <Text style={styles.bigBtnText}>CANCEL</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function ChoiceBtn({ label, color = colors.brand, onPress }: { label: string; color?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.choice, { backgroundColor: color }, pressed && { opacity: 0.8 }]}>
      <Text style={[styles.bigBtnText, { color: onColor(color) }]}>{label}</Text>
    </Pressable>
  );
}

const display = { fontWeight: '900' as const, fontStyle: 'italic' as const, letterSpacing: 0.3 };

const styles = StyleSheet.create({
  menuBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.brand, height: 50, paddingHorizontal: 16, gap: 18, zIndex: 50 },
  menuBtn: { paddingHorizontal: 12, height: 50, justifyContent: 'center' },
  menuText: { color: colors.white, fontSize: 20, ...display },
  appTitle: { color: colors.white, fontSize: 17, ...display, marginLeft: 30 },
  dropdown: {
    position: 'absolute',
    top: 50,
    left: 0,
    minWidth: 220,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 6,
    zIndex: 60,
  },
  dropItem: { paddingHorizontal: 14, paddingVertical: 10 },
  dropText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  infoRow: { flexDirection: 'row', gap: 16, paddingHorizontal: 12, paddingTop: 10, zIndex: 40 },
  pickRow: { flexDirection: 'row', height: 42 },
  pickLabel: { width: '38%', backgroundColor: colors.panel2, justifyContent: 'center', alignItems: 'center' },
  pickLabelText: { fontWeight: '800', color: colors.text, fontSize: 13, letterSpacing: 0.4 },
  pickValue: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, borderWidth: 1, borderColor: colors.panel2 },
  pickValueText: { color: colors.muted, fontSize: 14 },
  box: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line, padding: 8, gap: 6, minHeight: 94, justifyContent: 'center' },
  boxTitle: { color: colors.text, fontWeight: '800', fontSize: 13, textAlign: 'center', letterSpacing: 0.3 },
  clock: { fontSize: 44, color: colors.text, fontWeight: '300', fontVariant: ['tabular-nums'] },
  bigBtn: { paddingHorizontal: 16, height: 46, justifyContent: 'center', borderRadius: radius.sm },
  bigBtnText: { color: colors.white, fontWeight: '900', fontSize: 15, letterSpacing: 0.3 },
  ssRow: { flexDirection: 'row', alignItems: 'center' },
  ssName: { flex: 1, color: colors.muted, fontSize: 13, fontWeight: '600' },
  ssWon: { width: 30, textAlign: 'center', fontWeight: '800', color: colors.text },
  ssCell: { width: 34, textAlign: 'center', color: colors.muted, fontVariant: ['tabular-nums'] },
  feeds: { flex: 1, gap: 26, paddingTop: 8 },
  feedText: { color: colors.faint, fontWeight: '700', fontSize: 13 },
  sb: { flexDirection: 'row', marginHorizontal: 12, marginTop: 12, height: 96, borderWidth: 1, borderColor: colors.line },
  sbTeam: { flex: 1, flexDirection: 'row' },
  sbStrip: { width: 18 },
  sbName: { flex: 1, justifyContent: 'center', paddingHorizontal: 10 },
  sbNameText: { fontSize: 22, fontWeight: '900', color: colors.text },
  sbScoreBox: { width: '32%', alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.line },
  sbScore: { fontSize: 62, fontWeight: '900', color: colors.text, fontVariant: ['tabular-nums'] },
  sbBall: { position: 'absolute', top: 8 },
  sbMid: { width: 150, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.bg },
  countBadge: { position: 'absolute', top: 0, backgroundColor: colors.stop, paddingHorizontal: 8, paddingVertical: 3 },
  countBadgeText: { color: colors.white, fontWeight: '800', fontSize: 11 },
  sbSet: { fontSize: 20, fontWeight: '800', color: colors.text },
  endSet: { backgroundColor: colors.panel2, paddingHorizontal: 22, paddingVertical: 5 },
  endSetText: { color: colors.white, fontWeight: '800', fontSize: 12 },
  log: { width: 260, paddingTop: 10, paddingRight: 12, gap: 6 },
  logTitle: { fontSize: 20, fontWeight: '800', color: colors.muted, flex: 1, letterSpacing: 0.3 },
  logExpand: { borderWidth: 1, borderColor: colors.line, padding: 3 },
  logList: { flex: 1, backgroundColor: colors.panel, maxHeight: 900 },
  logRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5, paddingVertical: 2 },
  logScore: { width: 38, fontSize: 11, color: colors.muted, fontWeight: '700', fontVariant: ['tabular-nums'] },
  logDot: { width: 7, height: 7, borderRadius: 4, marginTop: 4 },
  logText: { flex: 1, fontSize: 12, color: colors.muted },
  modalBack: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  modal: { backgroundColor: colors.white, padding: 20, gap: 12, minWidth: 420, borderRadius: radius.md },
  modalTitle: { fontSize: 20, fontWeight: '900', color: colors.text, textAlign: 'center' },
  choice: { minHeight: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: radius.sm, flex: 1 },
});
