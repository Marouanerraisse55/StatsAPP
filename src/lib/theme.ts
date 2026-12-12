// White and green, laid out like NCAA LiveStats.
export const colors = {
  brand: '#1B5E32', // menu bar, primary actions
  brandDark: '#0F3F21',
  brandMid: '#2E7D4A',
  brandSoft: '#E7F3EB',
  brandTint: '#F3F9F5',
  bg: '#FFFFFF',
  panel: '#F2F4F3', // grey LiveStats panels
  panel2: '#E4E8E6',
  slot: '#9AA39E', // empty lineup slot
  line: '#D5DBD8',
  text: '#16211B',
  muted: '#6B7770',
  faint: '#A7B0AB',
  go: '#4CB944', // START / CONFIRM green
  stop: '#6E7672', // DISMISS / CANCEL grey
  good: '#1E8A4C',
  bad: '#D93636',
  info: '#2563EB',
  libero: '#F5B82E',
  white: '#FFFFFF',
  black: '#000000',
  // aliases used by the setup and report screens
  light: '#F5F7F6',
  card: '#FFFFFF',
  border: '#E2E9E4',
  ink: '#0F1C14',
  inkMuted: '#667468',
  accent: '#F5B82E',
};

export const TEAM_COLORS = ['#1B5E32', '#8BC79A', '#0F3F21', '#B91C1C', '#1D4ED8', '#93C5FD', '#7C3AED', '#C2410C', '#0E7490', '#374151'];

export const radius = { sm: 4, md: 8, lg: 14 };

/** Dark text on light team colors, white text on dark ones. */
export function onColor(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#10261A' : '#FFFFFF';
}

/** Pressable state; `hovered` is provided on web (laptop) only. */
export type Press = { pressed: boolean; hovered?: boolean };
