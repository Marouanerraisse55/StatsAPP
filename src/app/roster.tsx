import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ColorPicker, POSITIONS } from '@/components/team';
import { Btn, Card, Field, Icon, Label } from '@/components/ui';
import { removePlayer, savePlayer, sortPlayers, uid, updateTeam, useStore } from '@/lib/store';
import { colors } from '@/lib/theme';
import type { Player, Position } from '@/lib/types';

export default function Roster() {
  const team = useStore((s) => s.team);
  const [editing, setEditing] = useState<Player | null>(null);

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Card>
        <Label>Team name</Label>
        <Field value={team.name} onChangeText={(name) => updateTeam({ name })} placeholder="Team name" />
        <Label>Scoreboard code</Label>
        <Field value={team.short} onChangeText={(short) => updateTeam({ short: short.toUpperCase().slice(0, 4) })} placeholder="AUI" style={{ width: 120 }} />
        <Label>Color</Label>
        <ColorPicker value={team.color} onChange={(color) => updateTeam({ color })} />
      </Card>

      <Card>
        <Label>{editing ? 'Edit player' : 'Add player'}</Label>
        <PlayerForm key={editing?.id ?? 'new'} initial={editing} onDone={() => setEditing(null)} />
      </Card>

      <Label>Players ({team.players.length})</Label>
      <Card style={{ padding: 0, gap: 0 }}>
        {sortPlayers(team.players).map((p, i) => (
          <Pressable key={p.id} onPress={() => setEditing(p)} style={[styles.row, i > 0 && styles.rowBorder]}>
            <View style={[styles.num, { backgroundColor: p.position === 'L' ? colors.libero : team.color }]}>
              <Text style={styles.numText}>{p.number || '–'}</Text>
            </View>
            <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: colors.ink }}>{p.name}</Text>
            <Text style={styles.pos}>{p.position}</Text>
            <Icon name="create-outline" size={18} color={colors.inkMuted} />
          </Pressable>
        ))}
      </Card>
    </ScrollView>
  );
}

function PlayerForm({ initial, onDone }: { initial: Player | null; onDone: () => void }) {
  const [number, setNumber] = useState(initial?.number ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [position, setPosition] = useState<Position>(initial?.position ?? 'OH');

  const save = () => {
    if (!name.trim()) return;
    savePlayer({ id: initial?.id ?? uid(), number: number.trim(), name: name.trim(), position });
    setNumber('');
    setName('');
    onDone();
  };

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Field value={number} onChangeText={setNumber} placeholder="#" keyboardType="number-pad" maxLength={3} style={{ width: 64, textAlign: 'center' }} />
        <Field value={name} onChangeText={setName} placeholder="Player name" style={{ flex: 1 }} onSubmitEditing={save} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {POSITIONS.map((p) => (
          <Pressable key={p} onPress={() => setPosition(p)} style={[styles.chip, position === p && styles.chipOn]}>
            <Text style={[styles.chipText, position === p && { color: colors.white }]}>{p}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn label={initial ? 'Save' : 'Add player'} icon="checkmark" onPress={save} disabled={!name.trim()} style={{ flex: 1 }} />
        {initial && (
          <>
            <Btn label="Cancel" variant="outline" onPress={onDone} />
            <Btn
              label="Remove"
              color={colors.bad}
              icon="trash"
              onPress={() => {
                removePlayer(initial.id);
                onDone();
              }}
            />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, maxWidth: 820, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  num: { width: 36, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  numText: { fontWeight: '900', color: colors.white },
  pos: { fontWeight: '700', color: colors.inkMuted, fontSize: 12 },
  chip: { paddingHorizontal: 14, minHeight: 34, justifyContent: 'center', borderRadius: 17, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  chipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontWeight: '700', color: colors.ink },
});
