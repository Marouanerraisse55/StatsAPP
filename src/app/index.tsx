import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Btn, Card, Icon, Label } from '@/components/ui';
import { replay } from '@/lib/engine';
import { resultLine } from '@/lib/report';
import { deleteMatch, useStore } from '@/lib/store';
import { colors, radius } from '@/lib/theme';
import type { Match } from '@/lib/types';

export default function Home() {
  const matches = useStore((s) => s.matches);
  const team = useStore((s) => s.team);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.hero}>
        <Icon name="stats-chart" size={26} color={colors.white} />
        <Text style={styles.heroTitle}>Volleyball LiveStats</Text>
        <Text style={styles.heroSub}>
          {team.name} · {team.players.length} players · NCAA rules and box score
        </Text>
      </View>

      <View style={styles.actions}>
        <Btn label="New match" icon="add-circle" onPress={() => router.push('/new-match')} style={{ flex: 1 }} />
        <Btn label="My team" icon="people" variant="outline" onPress={() => router.push('/roster')} style={{ flex: 1 }} />
      </View>

      <Label>Matches</Label>
      {matches.length === 0 && (
        <Card>
          <Text style={{ color: colors.inkMuted }}>
            No matches yet. Create one, enter both starting lineups, then record every rally: serve, reception, attack, dig, block. The score, rotations and the NCAA box score update automatically.
          </Text>
        </Card>
      )}
      {matches.map((m) => (
        <MatchRow key={m.id} match={m} />
      ))}
    </ScrollView>
  );
}

function MatchRow({ match }: { match: Match }) {
  const [confirm, setConfirm] = useState(false);
  const g = replay(match);
  const open = () => router.push(g.phase.kind === 'over' ? `/match/${match.id}/report` : `/match/${match.id}`);
  return (
    <Card style={{ gap: 10 }}>
      <Pressable onPress={open} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.matchTitle}>
            {match.home.name} vs {match.away.name}
          </Text>
          <Text style={{ color: colors.inkMuted, fontSize: 13 }}>
            {match.date}
            {match.site ? ` · ${match.site}` : ''}
          </Text>
          <Text style={{ fontWeight: '700', color: g.finished ? colors.brand : colors.bad }}>{resultLine(match, g)}</Text>
        </View>
        <Icon name="chevron-forward" size={20} color={colors.inkMuted} />
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        {!g.finished && <Btn small label="Open console" icon="play" onPress={() => router.push(`/match/${match.id}`)} />}
        <Btn small label="Box score" icon="document-text" variant="outline" onPress={() => router.push(`/match/${match.id}/report`)} />
        <View style={{ flex: 1 }} />
        <Btn
          small
          label={confirm ? 'Tap to confirm' : 'Delete'}
          icon="trash"
          variant={confirm ? 'primary' : 'ghost'}
          color={colors.bad}
          onPress={() => (confirm ? deleteMatch(match.id) : setConfirm(true))}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, maxWidth: 820, width: '100%', alignSelf: 'center' },
  hero: { backgroundColor: colors.brand, borderRadius: radius.lg, padding: 20, gap: 6 },
  heroTitle: { color: colors.white, fontSize: 22, fontWeight: '800' },
  heroSub: { color: colors.brandSoft, fontSize: 13 },
  actions: { flexDirection: 'row', gap: 10 },
  matchTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
});
