import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ControlsRow, CourtArea, Overlay, type TileState } from '@/components/console/Court';
import { ActionLog, Choice, ChoiceBtn, InfoRow, MenuBar, Scoreboard } from '@/components/console/Frame';
import { LineupEditor } from '@/components/console/LineupEditor';
import { replay, type Phase } from '@/lib/engine';
import { printReport } from '@/lib/print';
import { passRatedZero, push, replayRally, startSet, undo, useMatch } from '@/lib/store';
import { colors, radius, type Press } from '@/lib/theme';
import { attackZoneFor, serveZoneFor } from '@/lib/scout';
import { other, type Lineup, type Match, type PassRating, type Side, type StatCode, type Zone } from '@/lib/types';

type Dialog = null | 'cards' | 'timeout' | 'challenge' | 'help';
type Pick = { side: Side; id: string } | null;

export default function Console() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const match = useMatch(id);
  if (!match) return <Text style={{ padding: 24 }}>Match not found.</Text>;
  return <LiveStats match={match} />;
}

function LiveStats({ match }: { match: Match }) {
  const g = replay(match);
  const { width } = useWindowDimensions();
  const [flip, setFlip] = useState(false);
  const [editingLineup, setEditingLineup] = useState(false);
  const [selected, setSelected] = useState<Pick>(null); // attacker
  const [passer, setPasser] = useState<string | null>(null); // waiting for the pass rating
  const [attackZone, setAttackZone] = useState<Zone | null>(null); // override of the default zone
  const [serveZone, setServeZone] = useState<Zone | null>(null);
  const [blockers, setBlockers] = useState<string[]>([]);
  const [benchPick, setBenchPick] = useState<Pick>(null); // player coming in
  const [bheSide, setBheSide] = useState<Side | null>(null);
  const [blockErrorSide, setBlockErrorSide] = useState<Side | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [cardColor, setCardColor] = useState<'yellow' | 'red'>('yellow');
  const [typed, setTyped] = useState('');

  const phase = g.phase;
  const left: Side = flip ? 'away' : 'home';
  const set = g.set;
  const pregame = match.pregame ?? (match.events.length ? 'done' : 'pending');
  const needsLineup = phase.kind === 'lineup';
  const nextSet = g.sets.length + 1;

  // Clear transient picks whenever a new event is recorded.
  const eventsKey = match.events.length;
  const [seenKey, setSeenKey] = useState(eventsKey);
  if (seenKey !== eventsKey) {
    setSeenKey(eventsKey);
    setSelected(null);
    setPasser(null);
    setAttackZone(null);
    setServeZone(null);
    setBlockers([]);
    setBenchPick(null);
    setBheSide(null);
  }

  // Zones default to where the player stands; a tap on a zone chip overrides.
  const posOf = (side: Side, pid: string) => g.teams[side].positions.indexOf(pid);
  const zoneOfAttack: Zone | null = selected?.id ? (attackZone ?? attackZoneFor(posOf(selected.side, selected.id))) : null;
  const zoneOfServe: Zone | null = passer && 'side' in phase ? (serveZone ?? serveZoneFor(posOf(phase.side, passer)) ?? null) : null;

  const record = (evs: Parameters<typeof push>[2]) => push(match.id, set, evs);
  const stat = (side: Side, playerId: string | null, code: StatCode) => record([{ kind: 'stat', side, playerId, code }]);
  const mark = (side: Side, what: 'noassist' | 'noblock' | 'nodig' | 'noreceiver' | 'freeball' | 'noset') => record([{ kind: 'mark', side, what }]);

  // ---- rally actions ---------------------------------------------------------
  const serve = (code: 'SA' | 'SE' | 'S0') => phase.kind === 'serve' && stat(phase.side, phase.server, code);
  const attack = (code: 'K' | 'AE' | 'A0', withBlockError = false) => {
    if (phase.kind !== 'attack' || !selected?.id) return;
    const side = selected.side;
    const evs: Parameters<typeof push>[2] = [{ kind: 'stat', side, playerId: selected.id, code, zone: zoneOfAttack ?? undefined }];
    if (code === 'K') {
      // Assist: the setter; with no set, the player who passed or dug the ball (NCAA manual, Assists A.R. 3).
      const helper = side === phase.side ? (phase.setter ?? lastContact(match, set, side)) : null;
      evs.push(helper && helper !== selected.id ? { kind: 'stat', side, playerId: helper, code: 'AST' } : { kind: 'mark', side, what: 'noassist' });
    }
    record(evs);
    if (withBlockError) setBlockErrorSide(other(side));
  };
  /** Pass rating 3-2-1-0; a 0 turns the serve into an ace with a reception error. */
  const rate = (r: PassRating) => {
    if (phase.kind !== 'reception' || !passer) return;
    const zone = zoneOfServe ?? undefined;
    if (r === 0) passRatedZero(match.id, set, phase.side, passer, zone);
    else record([{ kind: 'stat', side: phase.side, playerId: passer, code: 'R0', rating: r, zone }]);
  };
  const confirmBlock = () => {
    if (phase.kind !== 'block') return;
    if (!blockers.length) return mark(phase.side, 'noblock');
    const code: StatCode = blockers.length === 1 ? 'BS' : 'BA';
    record(blockers.map((pid) => ({ kind: 'stat' as const, side: phase.side, playerId: pid, code })));
  };
  const none = () => {
    if (phase.kind === 'set') mark(phase.side, 'noset');
    else if (phase.kind === 'assist') mark(phase.side, 'noassist');
    else if (phase.kind === 'block') mark(phase.side, 'noblock');
    else if (phase.kind === 'dig') mark(phase.side, 'nodig');
    else if (phase.kind === 'aceReceiver') mark(phase.side, 'noreceiver');
  };

  const onTile = (side: Side, pid: string) => {
    if (bheSide) {
      if (side === bheSide) stat(side, pid, 'BHE');
      return setBheSide(null);
    }
    if (blockErrorSide) {
      if (side === blockErrorSide) stat(side, pid, 'BE');
      return setBlockErrorSide(null);
    }
    if (benchPick) {
      if (side !== benchPick.side) return;
      const t = g.teams[side];
      const inId = benchPick.id;
      const pos = t.positions.indexOf(pid);
      if (t.liberos.includes(inId)) {
        // Libero replaces a back-row player (I, V, VI) or the other libero.
        if ([0, 4, 5].includes(pos) || t.liberos.includes(pid)) record([{ kind: 'libero', side, outId: pid, inId }]);
      } else if (t.liberos.includes(pid)) {
        record([{ kind: 'libero', side, outId: pid, inId }]);
      } else {
        record([{ kind: 'sub', side, outId: pid, inId }]);
      }
      return setBenchPick(null);
    }
    switch (phase.kind) {
      case 'reception':
        if (side === phase.side) {
          setPasser(passer === pid ? null : pid);
          setServeZone(null);
        }
        break;
      case 'set':
        if (side === phase.side) record([{ kind: 'set', side, playerId: pid }]);
        break;
      case 'dig':
        if (side === phase.side) stat(side, pid, 'DIG');
        break;
      case 'assist':
        if (side === phase.side) stat(side, pid, 'AST');
        break;
      case 'aceReceiver':
        if (side === phase.side) record([{ kind: 'stat', side, playerId: pid, code: 'RE', rating: 0, zone: serveZoneFor(posOf(side, pid)) }]);
        break;
      case 'block':
        if (side === phase.side) setBlockers((b) => (b.includes(pid) ? b.filter((x) => x !== pid) : b.length < 3 ? [...b, pid] : b));
        break;
      case 'attack':
        setSelected(selected?.id === pid ? null : { side, id: pid });
        setAttackZone(null);
        break;
    }
  };

  const onBench = (side: Side, pid: string) => setBenchPick(benchPick?.id === pid ? null : { side, id: pid });

  const tileState = (side: Side, pid: string): TileState => {
    if (selected?.id === pid || passer === pid || blockers.includes(pid)) return 'selected';
    const want: Side | null = bheSide ?? blockErrorSide ?? (benchPick ? benchPick.side : expectedSide(phase));
    return want && want !== side ? 'dim' : 'normal';
  };

  // ---- keyboard ---------------------------------------------------------------
  const targetSide = (): Side | null => (phase.kind === 'attack' ? (selected?.side ?? phase.side) : expectedSide(phase));
  const handlers = useRef<(e: KeyboardEvent) => void>(() => {});
  const onKey = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || editingLineup) return;
    const k = e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && k === 'z') {
      e.preventDefault();
      return undo(match.id);
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (phase.kind === 'reception' && passer && /^[0-3]$/.test(e.key) && !typed) return rate(Number(e.key) as PassRating);
    if (/^[0-9]$/.test(e.key) && !(phase.kind === 'attack' && selected?.id && e.key === '0' && !typed)) {
      setTyped((t) => (t + e.key).slice(-2));
      return;
    }
    if (k === 'escape') {
      setSelected(null);
      setPasser(null);
      setBenchPick(null);
      setBheSide(null);
      setBlockErrorSide(null);
      setTyped('');
      return;
    }
    if (k === 'u' || k === 'backspace') return undo(match.id);
    if (phase.kind === 'serve') {
      if (k === 'a') serve('SA');
      else if (k === 'e') serve('SE');
      else if (k === ' ' || k === 'i') {
        e.preventDefault();
        serve('S0');
      }
    } else if (phase.kind === 'attack') {
      if (k === 'k') attack('K');
      else if (k === 'e') attack('AE');
      else if (k === '0' || k === 'i') attack('A0');
      else if (k === 'f') mark(selected?.side ?? phase.side, 'freeball');
      else if (k === 'tab') {
        e.preventDefault();
        setSelected({ side: other(selected?.side ?? phase.side), id: '' });
      }
    } else if ((phase.kind === 'reception' || phase.kind === 'set') && k === 'f') mark(phase.side, 'freeball');
    else if (phase.kind === 'block' && k === 'enter') confirmBlock();
    if (k === 'n') none();
    if (k === 't' && phase.kind === 'aceReceiver') stat(phase.side, null, 'RE');
  };
  useEffect(() => {
    handlers.current = onKey;
  });
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'web') return;
      const h = (e: KeyboardEvent) => handlers.current(e);
      window.addEventListener('keydown', h);
      return () => window.removeEventListener('keydown', h);
    }, []),
  );
  useEffect(() => {
    if (!typed) return;
    const t = setTimeout(() => {
      const side = targetSide();
      if (side) {
        const p = match[side].players.find((x) => x.number === typed);
        if (p && g.teams[side].positions.includes(p.id)) onTile(side, p.id);
      }
      setTyped('');
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);

  // ---- lineup -----------------------------------------------------------------
  const prevStart = [...match.events].reverse().find((e) => e.kind === 'setstart');
  const previous = prevStart?.kind === 'setstart' ? prevStart.lineups : null;
  const defaultFirst: Side = prevStart?.kind === 'setstart' && nextSet !== match.bestOf ? other(prevStart.first) : 'home';
  const confirmLineup = (first: Side, lineups: Record<Side, Lineup>) => {
    startSet(match.id, nextSet, first, lineups);
    setEditingLineup(false);
  };

  // ---- menus ------------------------------------------------------------------
  const menus = {
    FILE: [
      { label: 'New match', onPress: () => router.push('/new-match') },
      { label: 'All matches', onPress: () => router.dismissTo('/') },
      { label: 'Close console', onPress: () => router.dismissTo('/') },
    ],
    GAME: [
      { label: 'Line up', onPress: () => setEditingLineup(true), disabled: !needsLineup || pregame === 'pending' || g.finished },
      { label: 'End set', onPress: () => setEditingLineup(true), disabled: !(needsLineup && g.set > 0) || g.finished },
      { label: 'Switch sides', onPress: () => setFlip(!flip) },
      { label: 'Step back (undo)', onPress: () => undo(match.id) },
    ],
    REPORTS: [
      { label: 'Box score', onPress: () => router.push(`/match/${match.id}/report`) },
      { label: 'Print our team report', onPress: () => printReport(match, 'us') },
      { label: 'Print opponent scouting report', onPress: () => printReport(match, 'opp') },
      { label: 'Print full box score', onPress: () => printReport(match) },
    ],
    SETTINGS: [
      { label: 'My team roster', onPress: () => router.push('/roster') },
    ],
    HELP: [{ label: 'Keyboard shortcuts', onPress: () => setDialog('help') }],
  };

  // ---- layout -----------------------------------------------------------------
  const overlay = pregame === 'pending' && g.set === 0 ? 'START OR DISMISS COUNTDOWN\nTO CONFIGURE LINEUP' : null;
  const locked = needsLineup || phase.kind === 'over';
  const center =
    phase.kind === 'over' ? (
      <Pressable onPress={() => router.push(`/match/${match.id}/report`)} style={styles.lineUp}>
        <Text style={styles.lineUpText}>Box Score</Text>
        <Text style={styles.lineUpSub}>{match[g.winner!].name} wins</Text>
      </Pressable>
    ) : (
      <Pressable onPress={() => pregame !== 'pending' && setEditingLineup(true)} style={styles.lineUp}>
        <Text style={styles.lineUpText}>Line Up</Text>
        {g.set > 0 && <Text style={styles.lineUpSub}>Set {nextSet}</Text>}
      </Pressable>
    );

  const main = (
    <View style={styles.root}>
      <MenuBar menus={menus} onQuickPrint={() => printReport(match)} onClose={() => router.dismissTo('/')} />
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <View style={{ flex: 1 }}>
          <InfoRow match={match} g={g} />
          <Scoreboard match={match} g={g} left={left} onEndSet={() => setEditingLineup(true)} />
          {editingLineup ? (
            <LineupEditor match={match} setNo={nextSet} left={left} previous={previous} defaultFirst={defaultFirst} onCancel={() => setEditingLineup(false)} onConfirm={confirmLineup} />
          ) : (
            <View style={{ flex: 1 }}>
              <ControlsRow g={g} left={left} disabled={locked} onCards={() => setDialog('cards')} onTimeout={() => setDialog('timeout')} onChallenge={() => setDialog('challenge')} />
              <CourtArea
                match={match}
                g={g}
                left={left}
                locked={locked}
                center={center}
                tileState={tileState}
                benchSelected={benchPick?.id ?? null}
                bheSide={bheSide}
                onTile={onTile}
                onBench={onBench}
                onBHE={(side) => setBheSide(bheSide === side ? null : side)}
                onPoint={(side) => record([{ kind: 'point', side, reason: 'Point awarded' }])}
                onReplay={() => replayRally(match.id, set, g.serving)}
                onStepBack={() => undo(match.id)}
                prompt={
                  <Prompt
                    match={match}
                    phase={phase}
                    selected={selected}
                    passer={passer}
                    rate={rate}
                    attackZone={zoneOfAttack}
                    setAttackZone={setAttackZone}
                    serveZone={zoneOfServe}
                    setServeZone={setServeZone}
                    blockers={blockers}
                    typed={typed}
                    status={
                      bheSide
                        ? `BALL HANDLING ERROR ${match[bheSide].short}: tap the player`
                        : blockErrorSide
                          ? `BLOCKING ERROR ${match[blockErrorSide].short}: tap the blocker`
                          : benchPick
                            ? `SUBSTITUTION ${match[benchPick.side].short}: tap the player going out`
                            : null
                    }
                    serve={serve}
                    attack={attack}
                    confirmBlock={confirmBlock}
                    none={none}
                    freeball={(s) => mark(s, 'freeball')}
                    teamRE={(s) => stat(s, null, 'RE')}
                    blockError={() => (phase.kind === 'assist' ? setBlockErrorSide(other(phase.side)) : attack('K', true))}
                  />
                }
              />
              {overlay && <Overlay text={overlay} />}
            </View>
          )}
        </View>
        <ActionLog match={match} g={g} />
      </View>

      {dialog === 'timeout' && (
        <Choice title="TIMEOUT" onClose={() => setDialog(null)}>
          <View style={styles.choiceRow}>
            {([left, other(left)] as Side[]).map((s) => (
              <ChoiceBtn
                key={s}
                label={`${match[s].name} (${g.teams[s].timeouts})`}
                color={match[s].color}
                onPress={() => {
                  record([{ kind: 'timeout', side: s }]);
                  setDialog(null);
                }}
              />
            ))}
          </View>
        </Choice>
      )}
      {dialog === 'challenge' && (
        <Choice title="CHALLENGE" onClose={() => setDialog(null)}>
          {([left, other(left)] as Side[]).map((s) => (
            <View key={s} style={styles.choiceRow}>
              <Text style={styles.choiceLabel}>{match[s].short}</Text>
              {(['successful', 'unsuccessful'] as const).map((r) => (
                <ChoiceBtn
                  key={r}
                  label={r.toUpperCase()}
                  color={r === 'successful' ? colors.go : colors.stop}
                  onPress={() => {
                    record([{ kind: 'challenge', side: s, result: r }]);
                    setDialog(null);
                  }}
                />
              ))}
            </View>
          ))}
          <Text style={styles.choiceHint}>A successful challenge that changes the point: STEP BACK the rally and record the correct result.</Text>
        </Choice>
      )}
      {dialog === 'cards' && (
        <Choice title="CARDS" onClose={() => setDialog(null)}>
          <View style={styles.choiceRow}>
            {(['yellow', 'red'] as const).map((c) => (
              <Pressable key={c} onPress={() => setCardColor(c)} style={[styles.card, { backgroundColor: c === 'yellow' ? '#F5D90A' : colors.bad }, cardColor === c && styles.cardOn]}>
                <Text style={{ fontWeight: '900', color: c === 'yellow' ? colors.text : colors.white }}>{c.toUpperCase()}</Text>
              </Pressable>
            ))}
          </View>
          {([left, other(left)] as Side[]).map((s) => (
            <View key={s} style={{ gap: 6 }}>
              <Text style={styles.choiceLabel}>{match[s].name}</Text>
              <View style={[styles.choiceRow, { flexWrap: 'wrap' }]}>
                <CardTarget
                  label="TEAM"
                  onPress={() => {
                    record([{ kind: 'card', side: s, playerId: null, color: cardColor }]);
                    setDialog(null);
                  }}
                />
                {match[s].players.map((p) => (
                  <CardTarget
                    key={p.id}
                    label={p.number || p.name}
                    onPress={() => {
                      record([{ kind: 'card', side: s, playerId: p.id, color: cardColor }]);
                      setDialog(null);
                    }}
                  />
                ))}
              </View>
            </View>
          ))}
          <Text style={styles.choiceHint}>Red card = point to the opponent.</Text>
        </Choice>
      )}
      {dialog === 'help' && (
        <Choice title="KEYBOARD SHORTCUTS" onClose={() => setDialog(null)}>
          {[
            ['Serve', 'Space = in play · A = ace · E = service error'],
            ['Players', 'type the jersey number (the team the prompt asks for)'],
            ['Pass rating', 'after the passer: 3 perfect · 2 good · 1 poor · 0 error (becomes an ace)'],
            ['Attack', 'number, then K = kill · E = error · 0 = in play · F = free ball · Tab = other team'],
            ['Block', 'numbers of the blockers, then Enter · N = no block'],
            ['Pass → set → attack', 'passer number, setter number (N = no set), attacker number, then K / E / 0'],
            ['Dig / block / ace', 'number · N = none · T = team reception error'],
            ['Step back', 'U, Backspace or Ctrl/Cmd+Z · Esc = cancel'],
          ].map(([a, b]) => (
            <View key={a} style={{ flexDirection: 'row', gap: 12 }}>
              <Text style={{ width: 140, fontWeight: '800', color: colors.text }}>{a}</Text>
              <Text style={{ flex: 1, color: colors.muted }}>{b}</Text>
            </View>
          ))}
        </Choice>
      )}
    </View>
  );

  // LiveStats is a desktop layout; below laptop width it scrolls sideways instead of squeezing.
  // On wide screens it still scrolls up and down, so a window shorter than the layout never cuts it off.
  return width >= 1180 ? (
    <ScrollView>{main}</ScrollView>
  ) : (
    <ScrollView horizontal contentContainerStyle={{ minWidth: 1180 }}>
      <ScrollView>{main}</ScrollView>
    </ScrollView>
  );
}

function expectedSide(phase: Phase): Side | null {
  switch (phase.kind) {
    case 'reception':
    case 'set':
    case 'dig':
    case 'block':
    case 'assist':
    case 'aceReceiver':
      return phase.side;
    default:
      return null;
  }
}

/** The last player of `side` who passed or dug the ball in the current rally. */
function lastContact(match: Match, set: number, side: Side): string | null {
  for (let i = match.events.length - 1; i >= 0; i--) {
    const e = match.events[i];
    if (e.set !== set || e.kind === 'setstart' || e.kind === 'point') return null;
    if (e.kind === 'stat' && e.side === side && (e.code === 'R0' || e.code === 'DIG')) return e.playerId;
    if (e.kind === 'stat' && e.side !== side) return null; // possession changed
  }
  return null;
}

function CardTarget({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ hovered }: Press) => [styles.cardTarget, hovered && { backgroundColor: colors.brandSoft }]}>
      <Text style={{ fontWeight: '800', color: colors.text }}>{label}</Text>
    </Pressable>
  );
}

// -----------------------------------------------------------------------------
// Prompt bar (next to STEP BACK): what the rally needs next
// -----------------------------------------------------------------------------
function Prompt(props: {
  match: Match;
  phase: Phase;
  selected: Pick;
  passer: string | null;
  rate: (r: PassRating) => void;
  attackZone: Zone | null;
  setAttackZone: (z: Zone) => void;
  serveZone: Zone | null;
  setServeZone: (z: Zone) => void;
  blockers: string[];
  typed: string;
  status: string | null;
  serve: (c: 'SA' | 'SE' | 'S0') => void;
  attack: (c: 'K' | 'AE' | 'A0', withBlockError?: boolean) => void;
  confirmBlock: () => void;
  none: () => void;
  freeball: (s: Side) => void;
  teamRE: (s: Side) => void;
  blockError: () => void;
}) {
  const { match, phase, selected, blockers } = props;
  const S = (s: Side) => match[s].short;
  const who = (side: Side, id: string | null | undefined) => {
    const p = id ? match[side].players.find((x) => x.id === id) : undefined;
    return p ? `#${p.number || '–'} ${p.name}` : '';
  };
  let text = '';
  let btns: { label: string; key?: string; color: string; onPress: () => void; disabled?: boolean }[] = [];
  let zones: { title: string; rows: Zone[][]; value: Zone | null; onPick: (z: Zone) => void } | null = null;

  switch (phase.kind) {
    case 'lineup':
      text = 'Line up the teams to start the set';
      break;
    case 'over':
      text = 'Match complete';
      break;
    case 'serve':
      text = `SERVE ${S(phase.side)} · ${who(phase.side, phase.server)}`;
      btns = [
        { label: 'IN PLAY', key: 'Space', color: colors.brandMid, onPress: () => props.serve('S0') },
        { label: 'ACE', key: 'A', color: colors.good, onPress: () => props.serve('SA') },
        { label: 'ERROR', key: 'E', color: colors.bad, onPress: () => props.serve('SE') },
      ];
      break;
    case 'reception':
      if (props.passer) {
        text = `PASS RATING ${who(phase.side, props.passer)}`;
        // Receiving court seen from behind its baseline: 4 3 2 at the net, 5 6 1 at the back.
        zones = { title: 'SERVE ZONE', rows: [['4', '3', '2'], ['5', '6', '1']], value: props.serveZone, onPick: props.setServeZone };
        btns = [
          { label: '3', key: 'perfect', color: colors.good, onPress: () => props.rate(3) },
          { label: '2', key: 'good', color: colors.brandMid, onPress: () => props.rate(2) },
          { label: '1', key: 'poor', color: '#C77700', onPress: () => props.rate(1) },
          { label: '0', key: 'error / ace', color: colors.bad, onPress: () => props.rate(0) },
        ];
      } else {
        text = `RECEPTION ${S(phase.side)} · tap the passer`;
        btns = [{ label: 'OVERPASS', key: 'F', color: colors.stop, onPress: () => props.freeball(phase.side) }];
      }
      break;
    case 'set':
      text = `SET ${S(phase.side)} · tap the setter`;
      btns = [
        { label: 'NO SET', key: 'N', color: colors.stop, onPress: props.none },
        { label: 'FREE BALL', key: 'F', color: colors.stop, onPress: () => props.freeball(phase.side) },
      ];
      break;
    case 'attack': {
      const side = selected?.side ?? phase.side;
      const setBy = phase.setter ? ` · set by ${who(phase.side, phase.setter)}` : '';
      text = selected?.id ? `ATTACK ${who(selected.side, selected.id)}${setBy}` : `ATTACK ${S(side)} · tap the attacker${setBy}`;
      const off = !selected?.id;
      if (!off) zones = { title: 'ATTACK FROM', rows: [['4', '3', '2'], ['B']], value: props.attackZone, onPick: props.setAttackZone };
      btns = [
        { label: 'KILL', key: 'K', color: colors.good, onPress: () => props.attack('K'), disabled: off },
        { label: 'ERROR', key: 'E', color: colors.bad, onPress: () => props.attack('AE'), disabled: off },
        { label: 'IN PLAY', key: '0', color: colors.brandMid, onPress: () => props.attack('A0'), disabled: off },
        { label: 'KILL + BLOCK ERROR', color: colors.good, onPress: props.blockError, disabled: off },
        { label: 'FREE BALL', key: 'F', color: colors.stop, onPress: () => props.freeball(side) },
      ];
      break;
    }
    case 'dig':
      text = `DIG ${S(phase.side)} · tap the digger`;
      btns = [{ label: 'NO DIG', key: 'N', color: colors.stop, onPress: props.none }];
      break;
    case 'block':
      text = blockers.length ? `BLOCK ${S(phase.side)} · ${blockers.map((b) => who(phase.side, b)).join(', ')}` : `BLOCKED? ${S(phase.side)} · tap the blockers`;
      btns = [
        { label: blockers.length === 1 ? 'BLOCK SOLO' : blockers.length ? 'BLOCK ASSIST' : 'CONFIRM', key: 'Enter', color: colors.good, onPress: props.confirmBlock, disabled: !blockers.length },
        { label: 'NO BLOCK', key: 'N', color: colors.stop, onPress: props.none },
      ];
      break;
    case 'assist':
      text = `ASSIST ${S(phase.side)} · tap the setter`;
      btns = [
        { label: 'NO ASSIST', key: 'N', color: colors.stop, onPress: props.none },
        ...(phase.blockError ? [] : [{ label: `BLOCK ERROR ${S(other(phase.side))}`, color: colors.bad, onPress: props.blockError }]),
      ];
      break;
    case 'aceReceiver':
      text = `ACE · reception error ${S(phase.side)} · tap the passer`;
      btns = [
        { label: 'TEAM', key: 'T', color: colors.bad, onPress: () => props.teamRE(phase.side) },
        { label: 'SKIP', key: 'N', color: colors.stop, onPress: props.none },
      ];
      break;
  }

  return (
    <>
      <View style={{ flex: 1, minWidth: 180, paddingHorizontal: 6 }}>
        <Text style={styles.promptText} numberOfLines={2}>
          {props.status ?? text}
        </Text>
      </View>
      {props.typed ? <Text style={styles.typed}>#{props.typed}</Text> : null}
      {zones && (
        <View style={styles.zones}>
          <Text style={styles.zonesTitle}>{zones.title}</Text>
          {zones.rows.map((row, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 3 }}>
              {row.map((z) => (
                <Pressable key={z} testID={`zone-${z}`} onPress={() => zones!.onPick(z)} style={[styles.zone, z === 'B' && { width: 87 }, zones!.value === z && styles.zoneOn]}>
                  <Text style={[styles.zoneText, zones!.value === z && { color: colors.white }]}>{z === 'B' ? 'BACK' : z}</Text>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      )}
      {btns.map((b) => (
        <Pressable key={b.label} disabled={b.disabled} onPress={b.onPress} style={({ pressed }) => [styles.pBtn, { backgroundColor: b.color }, (pressed || b.disabled) && { opacity: b.disabled ? 0.35 : 0.75 }]}>
          <Text style={styles.pBtnText}>{b.label}</Text>
          {b.key && <Text style={styles.pBtnKey}>{b.key}</Text>}
        </Pressable>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, minHeight: 900 },
  lineUp: { backgroundColor: colors.brand, width: 360, height: 180, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.brandDark },
  lineUpText: { color: colors.white, fontSize: 44, fontWeight: '800' },
  lineUpSub: { color: colors.brandSoft, fontSize: 16, fontWeight: '700' },
  promptText: { fontWeight: '800', color: colors.text, fontSize: 14 },
  typed: { fontSize: 22, fontWeight: '900', color: colors.brand, paddingHorizontal: 6 },
  pBtn: { minWidth: 78, height: 44, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  pBtnText: { color: colors.white, fontWeight: '900', fontSize: 14 },
  pBtnKey: { color: 'rgba(255,255,255,0.75)', fontSize: 9, fontWeight: '800' },
  zones: { alignItems: 'center', gap: 3, paddingHorizontal: 4 },
  zonesTitle: { fontSize: 9, fontWeight: '900', color: colors.muted, letterSpacing: 0.5 },
  zone: { width: 27, height: 22, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  zoneOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  zoneText: { fontSize: 11, fontWeight: '900', color: colors.text },
  choiceRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  choiceLabel: { fontWeight: '900', color: colors.text, minWidth: 50 },
  choiceHint: { color: colors.muted, fontSize: 12, maxWidth: 460 },
  card: { width: 90, height: 120, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', opacity: 0.5 },
  cardOn: { opacity: 1, borderWidth: 3, borderColor: colors.text },
  cardTarget: { minWidth: 46, height: 40, paddingHorizontal: 8, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
});

