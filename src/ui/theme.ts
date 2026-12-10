import { Platform } from 'react-native';

/** App chrome palette: dark lacquered wood with brass accents. */
export const colors = {
  bg: '#1a110b',
  bgRaised: '#26180f',
  panel: '#2e1d12',
  panelBorder: '#4a3020',
  brass: '#c9a45c',
  brassDim: '#8a6d3b',
  text: '#f3e7d0',
  textDim: '#bfa98a',
  textFaint: '#8c7760',
  danger: '#d0644a',
  ok: '#8fbf7a',
  overlay: 'rgba(10,6,3,0.72)',
};

export const fonts = {
  serif: Platform.select({ android: 'serif', ios: 'Georgia', default: 'Georgia, "Times New Roman", serif' }),
  sans: Platform.select({
    android: 'sans-serif',
    ios: 'System',
    default: 'system-ui, -apple-system, Roboto, sans-serif',
  }),
};

export interface BoardTheme {
  id: string;
  name: string;
  /** Dark wood playable squares (two tones for grain). */
  dark: [string, string];
  /** Light non-playable squares. */
  light: [string, string];
  /** Frame / border around the board. */
  frame: [string, string];
  frameInner: string;
  label: string;
  grain: string;
}

export const BOARD_THEMES: BoardTheme[] = [
  {
    id: 'teak',
    name: 'Ceylon Teak',
    dark: ['#5a3519', '#4a2a12'],
    light: ['#e9d3a8', '#dfc597'],
    frame: ['#2a170b', '#3b2210'],
    frameInner: '#c9a45c',
    label: '#e8cf9a',
    grain: 'rgba(0,0,0,0.13)',
  },
  {
    id: 'rosewood',
    name: 'Rosewood',
    dark: ['#4b1f17', '#3b1710'],
    light: ['#ecd9bd', '#e2cba9'],
    frame: ['#1f0d08', '#2f1610'],
    frameInner: '#b8925a',
    label: '#ecd1a6',
    grain: 'rgba(0,0,0,0.15)',
  },
  {
    id: 'walnut',
    name: 'Walnut & Maple',
    dark: ['#3f2b1d', '#33231a'],
    light: ['#f0e2c4', '#e6d5b0'],
    frame: ['#17100b', '#251a12'],
    frameInner: '#a88b5b',
    label: '#e6d3ac',
    grain: 'rgba(0,0,0,0.12)',
  },
];

export interface PieceTheme {
  id: string;
  name: string;
  ivory: { base: string; light: string; shadow: string; rim: string; mark: string };
  ebony: { base: string; light: string; shadow: string; rim: string; mark: string };
}

export const PIECE_THEMES: PieceTheme[] = [
  {
    id: 'classic',
    name: 'Ivory & Ebony',
    ivory: { base: '#f4ead2', light: '#fffaf0', shadow: '#cdbb94', rim: '#a8916a', mark: '#b08a3e' },
    ebony: { base: '#2a2420', light: '#58504a', shadow: '#0f0c0a', rim: '#000000', mark: '#d4af5f' },
  },
  {
    id: 'bone',
    name: 'Bone & Jet',
    ivory: { base: '#efe6d6', light: '#ffffff', shadow: '#c4b7a0', rim: '#958774', mark: '#8a2d22' },
    ebony: { base: '#1c1d22', light: '#4a4c55', shadow: '#060608', rim: '#000000', mark: '#c9c2b0' },
  },
];

export const boardThemeById = (id: string) => BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0];
export const pieceThemeById = (id: string) => PIECE_THEMES.find((t) => t.id === id) ?? PIECE_THEMES[0];

export const highlight = {
  selected: 'rgba(240, 200, 90, 0.55)',
  target: 'rgba(245, 214, 120, 0.9)',
  captureTarget: 'rgba(230, 110, 80, 0.95)',
  lastMove: 'rgba(240, 200, 90, 0.22)',
  path: 'rgba(240, 200, 90, 0.35)',
  movable: 'rgba(245, 214, 120, 0.5)',
  captured: 'rgba(200, 60, 40, 0.85)',
};
