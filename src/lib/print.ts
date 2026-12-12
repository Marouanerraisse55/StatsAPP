import { router } from 'expo-router';
import { Platform } from 'react-native';

import { reportHtml, teamReportHtml } from './report';
import type { Match } from './types';

/** Quick Print: open the NCAA box score in a new tab and print it (web); native opens the report screen. */
export function printReport(match: Match, kind: 'full' | 'us' | 'opp' = 'full') {
  if (Platform.OS !== 'web') return router.push(`/match/${match.id}/report`);
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(kind === 'full' ? reportHtml(match) : teamReportHtml(match, kind));
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
}
