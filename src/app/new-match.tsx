import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ColorPicker, POSITIONS } from '@/components/team';
import { Btn, Card, Field, Label, Segmented } from '@/components/ui';
import { createMatch, uid, useStore } from '@/lib/store';
import { colors, radius } from '@/lib/theme';
import type { Player, Position, Side, TeamInfo } from '@/lib/types';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** "12 Jane Doe OH" per line; number and position are optional. */
function parseRoster(text: string): Player[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^#?(\d{1,3})?[\s.,-]*(.*?)(?:\s+(OH|MB|OPP|S|L|DS))?$/i)!;
      const number = m[1] ?? '';
      const name = m[2]?.trim() || (number ? `Player ${number}` : line);
      const position = (m[3]?.toUpperCase() as Position) ?? 'OH';
      return { id: uid(), number, name, position };
    });
}

const rosterText = (players: Player[]) => players.map((p) => `${p.number} ${p.name} ${p.position}`.trim()).join('\n');

export default function NewMatch() {
  const team = useStore((s) => s.team);
  const saved = useStore((s) => s.opponents);
  const [mySide, setMySide] = useState<Side>('home');
  const [oppName, setOppName] = useState('');
  const [oppShort, setOppShort] = useState('');
  const [oppColor, setOppColor] = useState('#B91C1C');
  const [oppRoster, setOppRoster] = useState('');
  const [date, setDate] = useState(today);
  const [site, setSite] = useState('');
  const [bestOf, setBestOf] = useState<3 | 5>(5);
  const [mine, setMine] = useState<string[]>(() => team.players.map((p) => p.id));

  const load = (t: TeamInfo) => {
    setOppName(t.name);
    setOppShort(t.short);
    setOppColor(t.color);
    setOppRoster(rosterText(t.players));
  };

  const oppPlayers = parseRoster(oppRoster);
  const name = oppName.trim() || 'Opponent';
  const opponent: TeamInfo = {
    name,
    short: (oppShort.trim() || name.slice(0, 3)).toUpperCase(),
    color: oppColor,
    players: oppPlayers,
  };
  const myTeam: TeamInfo = { ...team, players: team.players.filter((p) => mine.includes(p.id)) };
  const ready = myTeam.players.length >= 6 && oppPlayers.length >= 6;

  const start = () => {
    const id = createMatch({
      date,
      site: site.trim(),
      bestOf,
      home: mySide === 'home' ? myTeam : opponent,
      away: mySide === 'home' ? opponent : myTeam,
      us: mySide,
    });
    router.replace(`/match/${id}`);
  };

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <View style={styles.cols}>
        <Card style={styles.col}>
          <Label>Match</Label>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Field value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" style={{ flex: 1 }} />
            <Field value={site} onChangeText={setSite} placeholder="Site / gym" style={{ flex: 1.4 }} />
          </View>
          <Segmented
            value={bestOf}
            onChange={setBestOf}
            options={[
              { value: 5, label: 'Best of 5 (to 25, 5th to 15)' },
              { value: 3, label: 'Best of 3' },
            ]}
          />
          <Label>{team.name} is</Label>
          <Segmented
            value={mySide}
            onChange={setMySide}
            options={[
              { value: 'home', label: 'Home' },
              { value: 'away', label: 'Visitor' },
            ]}
          />
          <Label>
            {team.name}: dressed players ({mine.length})
          </Label>
          <View style={styles.grid}>
            {team.players.map((p) => {
              const on = mine.includes(p.id);
              return (
                <Pressable
                  key={p.id}
                  onPress={() => setMine((s) => (on ? s.filter((x) => x !== p.id) : [...s, p.id]))}
                  style={[styles.chip, on && { backgroundColor: team.color, borderColor: team.color }]}>
                  <Text numberOfLines={1} style={[styles.chipText, on && { color: colors.white }]}>
                    {p.number ? `#${p.number} ` : ''}
                    {p.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card style={styles.col}>
          <Label>Opponent</Label>
          {saved.length > 0 && (
            <View style={styles.grid}>
              {saved.map((t) => (
                <Btn key={t.name} small variant="outline" label={t.name} onPress={() => load(t)} />
              ))}
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Field value={oppName} onChangeText={setOppName} placeholder="Opponent name" style={{ flex: 1 }} />
            <Field value={oppShort} onChangeText={(v) => setOppShort(v.toUpperCase().slice(0, 4))} placeholder="Code" style={{ width: 90 }} />
          </View>
          <ColorPicker value={oppColor} onChange={setOppColor} />
          <Label>Roster: one player per line, e.g. “12 Jane Doe MB”</Label>
          <Field
            value={oppRoster}
            onChangeText={setOppRoster}
            multiline
            placeholder={'1 Libero Name L\n4 Setter Name S\n7 Hitter Name OH\n…'}
            style={{ minHeight: 190, paddingTop: 10, textAlignVertical: 'top', fontFamily: 'monospace' }}
          />
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Btn
              small
              variant="outline"
              label="Numbers only (1–20)"
              onPress={() => setOppRoster(Array.from({ length: 20 }, (_, i) => `${i + 1}`).join('\n'))}
            />
            <Text style={{ color: colors.inkMuted, fontSize: 12 }}>
              {oppPlayers.length} players · positions: {POSITIONS.join(', ')}
            </Text>
          </View>
        </Card>
      </View>

      {!ready && <Text style={{ color: colors.bad, textAlign: 'center' }}>Each team needs at least 6 players.</Text>}
      <Btn label="Next: starting lineups" icon="arrow-forward" onPress={start} disabled={!ready} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, maxWidth: 1100, width: '100%', alignSelf: 'center', paddingBottom: 40 },
  cols: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  col: { flexGrow: 1, flexBasis: 380 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  chipText: { fontWeight: '600', color: colors.ink, fontSize: 13 },
});
