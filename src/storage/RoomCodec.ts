import {
  createStarterRoomState,
  FIREPLACE_YAW,
  STORAGE_SAVED_ROOMS_KEY,
} from '../constants.ts';
import {
  HolidayRoomState,
  HolidayThemeId,
  LightPattern,
  OrnamentKind,
  PlacedOrnamentData,
  PlacementZone,
  RoomLightingMode,
  SavedRoomEntry,
  TopperKind,
} from '../types.ts';

const ORNAMENT_KINDS: OrnamentKind[] = [
  'bauble',
  'icicle',
  'star_ornament',
  'candy_cane',
  'gingerbread',
  'bell',
  'pinecone',
  'snowflake',
  'stocking',
  'candle',
];

const THEMES: HolidayThemeId[] = ['classic', 'winter', 'whimsical'];
const TOPPERS: TopperKind[] = ['star', 'crystal', 'ribbon'];
const LIGHT_MODES: LightPattern[] = ['steady', 'twinkle', 'chase', 'hearth'];
const ZONES: PlacementZone[] = ['tree', 'mantel', 'stocking', 'table', 'box', 'free'];
const ROOM_LIGHTINGS: RoomLightingMode[] = ['cabin_full', 'hanging_lamp', 'candle_hearth'];

interface CompactRoomPayload {
  v: number;
  n: string;
  t: number;
  top: number;
  lm: number;
  lb: number;
  rl?: number;
  o: [number, number, number, number, number, number, number, number, number][];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeRoomCode(state: HolidayRoomState): string {
  const compact: CompactRoomPayload = {
    v: 1,
    n: state.name.slice(0, 42) || 'My Holiday Space',
    t: Math.max(0, THEMES.indexOf(state.theme)),
    top: Math.max(0, TOPPERS.indexOf(state.topper)),
    lm: Math.max(0, LIGHT_MODES.indexOf(state.lightMode)),
    lb: Math.round(Math.min(1, Math.max(0.05, state.lightBrightness)) * 100),
    rl: Math.max(0, ROOM_LIGHTINGS.indexOf(state.roomLighting ?? 'cabin_full')),
    o: state.ornaments.slice(0, 80).map((item) => {
      const baseVar = Math.abs(Math.floor(item.variant)) % 10;
      const packedVar = item.kind === 'candle' && item.lit === false ? baseVar + 10 : baseVar;
      return [
        Math.max(0, ORNAMENT_KINDS.indexOf(item.kind)),
        Math.max(0, THEMES.indexOf(item.theme)),
        Math.max(0, ZONES.indexOf(item.zone)),
        Math.round(item.position[0] * 1000),
        Math.round(item.position[1] * 1000),
        Math.round(item.position[2] * 1000),
        Math.round(item.yaw * 100),
        Math.round(item.scale * 100),
        packedVar,
      ];
    }),
  };
  return `HPR1.${toBase64Url(JSON.stringify(compact))}`;
}

export function extractRoomCodeFromInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('room=')) {
    try {
      const url = new URL(trimmed, window.location.origin);
      const param = url.searchParams.get('room');
      if (param) return param.trim();
    } catch {
      const match = trimmed.match(/room=([A-Za-z0-9._-]+)/);
      if (match) return match[1];
    }
  }
  return trimmed;
}

export function decodeRoomCode(rawInput: string): HolidayRoomState | null {
  const code = extractRoomCodeFromInput(rawInput);
  if (!code.startsWith('HPR1.')) return null;

  try {
    const json = fromBase64Url(code.slice(5));
    const parsed = JSON.parse(json) as Partial<CompactRoomPayload>;
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.o)) return null;

    const theme = THEMES[parsed.t ?? 0] ?? 'classic';
    const topper = TOPPERS[parsed.top ?? 0] ?? 'star';
    const lightMode = LIGHT_MODES[parsed.lm ?? 1] ?? 'twinkle';
    const lightBrightness = Math.min(1, Math.max(0.05, (parsed.lb ?? 85) / 100));
    const roomLighting = ROOM_LIGHTINGS[parsed.rl ?? 0] ?? 'cabin_full';

    const ornaments: PlacedOrnamentData[] = [];
    for (let i = 0; i < Math.min(parsed.o.length, 80); i++) {
      const tuple = parsed.o[i];
      if (!Array.isArray(tuple) || tuple.length < 9) continue;
      // The code comes from a (possibly hand-edited) URL, i.e. untrusted input:
      // a non-numeric entry would otherwise propagate NaN into positions/scales
      // and silently corrupt the physics bodies built from them.
      if (!tuple.slice(0, 9).every((n) => typeof n === 'number' && Number.isFinite(n))) continue;
      const kind = ORNAMENT_KINDS[tuple[0]] ?? 'bauble';
      const itemTheme = THEMES[tuple[1]] ?? theme;
      const zone = ZONES[tuple[2]] ?? 'tree';
      const rawVar = Math.abs(Math.floor(tuple[8]));
      const lit = kind === 'candle' ? rawVar < 10 : undefined;
      ornaments.push({
        id: `imp-${i}-${Math.random().toString(36).slice(2, 5)}`,
        kind,
        theme: itemTheme,
        zone,
        position: [
          Math.min(4, Math.max(-4, tuple[3] / 1000)),
          Math.min(3.5, Math.max(0, tuple[4] / 1000)),
          Math.min(2, Math.max(-4, tuple[5] / 1000)),
        ],
        yaw: Math.min(Math.PI * 4, Math.max(-Math.PI * 4, tuple[6] / 100)),
        scale: Math.min(2, Math.max(0.5, tuple[7] / 100)),
        variant: rawVar % 10,
        ...(lit !== undefined ? {lit} : {}),
      });
    }

    return {
      version: 1,
      name: typeof parsed.n === 'string' && parsed.n.trim() ? parsed.n.trim().slice(0, 42) : 'Shared Holiday Space',
      theme,
      topper,
      lightMode,
      lightBrightness,
      roomLighting,
      ornaments,
    };
  } catch {
    return null;
  }
}

export function buildShareUrl(code: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('room', code);
  return url.toString();
}

export function getRoomCodeFromCurrentUrl(): string | null {
  try {
    const url = new URL(window.location.href);
    const param = url.searchParams.get('room');
    return param ? param.trim() : null;
  } catch {
    return null;
  }
}

export function loadSavedRooms(): SavedRoomEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_SAVED_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SavedRoomEntry =>
        Boolean(entry && typeof entry.id === 'string' && typeof entry.code === 'string')
    );
  } catch {
    return [];
  }
}

export function saveRoomToLocalGallery(
  state: HolidayRoomState,
  author = 'You'
): SavedRoomEntry {
  const code = encodeRoomCode(state);
  const entry: SavedRoomEntry = {
    id: `local-${Date.now().toString(36)}`,
    name: state.name.trim() || 'My Alpine Tree',
    author,
    theme: state.theme,
    ornamentCount: state.ornaments.length,
    createdAt: Date.now(),
    code,
    isPreset: false,
  };
  const existing = loadSavedRooms();
  const next = [entry, ...existing.filter((e) => e.code !== code)].slice(0, 12);
  try {
    localStorage.setItem(STORAGE_SAVED_ROOMS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return entry;
}

export function deleteSavedRoom(id: string): SavedRoomEntry[] {
  const next = loadSavedRooms().filter((e) => e.id !== id);
  try {
    localStorage.setItem(STORAGE_SAVED_ROOMS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function getCuratedShowcaseRooms(): SavedRoomEntry[] {
  const classicState = createStarterRoomState('classic');
  classicState.name = 'Golden Alpine Hearth';

  const winterState = createStarterRoomState('winter');
  winterState.name = 'Glacial Starlight Pine';
  winterState.topper = 'crystal';
  winterState.lightMode = 'twinkle';
  winterState.roomLighting = 'hanging_lamp';
  winterState.ornaments = [
    {id: 'w1', kind: 'snowflake', theme: 'winter', zone: 'tree', position: [-0.56, 1.58, -1.59], yaw: 0, scale: 1.1, variant: 0},
    {id: 'w2', kind: 'icicle', theme: 'winter', zone: 'tree', position: [-0.82, 1.34, -1.62], yaw: -0.3, scale: 1.05, variant: 1},
    {id: 'w3', kind: 'icicle', theme: 'winter', zone: 'tree', position: [-0.31, 1.32, -1.58], yaw: 0.3, scale: 1.05, variant: 2},
    {id: 'w4', kind: 'bauble', theme: 'winter', zone: 'tree', position: [-0.67, 1.12, -1.44], yaw: 0, scale: 1.05, variant: 0},
    {id: 'w5', kind: 'snowflake', theme: 'winter', zone: 'tree', position: [-0.39, 1.06, -1.42], yaw: 0.2, scale: 1, variant: 3},
    {id: 'w6', kind: 'bauble', theme: 'winter', zone: 'tree', position: [-0.95, 0.92, -1.62], yaw: -0.5, scale: 1.1, variant: 1},
    {id: 'w7', kind: 'icicle', theme: 'winter', zone: 'tree', position: [-0.19, 0.9, -1.55], yaw: 0.4, scale: 1, variant: 4},
    {id: 'w8', kind: 'pinecone', theme: 'winter', zone: 'tree', position: [-0.77, 0.72, -1.34], yaw: -0.2, scale: 1, variant: 2},
    {id: 'w9', kind: 'bauble', theme: 'winter', zone: 'tree', position: [-0.42, 0.71, -1.32], yaw: 0.2, scale: 1.08, variant: 0},
    {id: 'w10', kind: 'stocking', theme: 'winter', zone: 'mantel', position: [0.62, 0.98, -1.76], yaw: FIREPLACE_YAW, scale: 1, variant: 0},
    {id: 'w11', kind: 'stocking', theme: 'winter', zone: 'mantel', position: [1.08, 0.98, -1.61], yaw: FIREPLACE_YAW, scale: 1, variant: 1},
    {id: 'w12', kind: 'candle', theme: 'winter', zone: 'mantel', position: [0.51, 1.29, -1.89], yaw: FIREPLACE_YAW, scale: 1, variant: 0, lit: true},
    {id: 'w13', kind: 'candle', theme: 'winter', zone: 'mantel', position: [0.84, 1.29, -1.78], yaw: FIREPLACE_YAW, scale: 1, variant: 1, lit: true},
    {id: 'w14', kind: 'candle', theme: 'winter', zone: 'mantel', position: [1.16, 1.29, -1.67], yaw: FIREPLACE_YAW, scale: 1, variant: 2, lit: false},
  ];

  const whimsicalState = createStarterRoomState('whimsical');
  whimsicalState.name = 'North Pole Toyshop';
  whimsicalState.topper = 'ribbon';
  whimsicalState.lightMode = 'chase';
  whimsicalState.ornaments = [
    {id: 'wh1', kind: 'candy_cane', theme: 'whimsical', zone: 'tree', position: [-0.56, 1.56, -1.59], yaw: 0, scale: 1.05, variant: 0},
    {id: 'wh2', kind: 'gingerbread', theme: 'whimsical', zone: 'tree', position: [-0.82, 1.33, -1.62], yaw: -0.3, scale: 1.08, variant: 1},
    {id: 'wh3', kind: 'bauble', theme: 'whimsical', zone: 'tree', position: [-0.31, 1.31, -1.58], yaw: 0.3, scale: 1.05, variant: 2},
    {id: 'wh4', kind: 'candy_cane', theme: 'whimsical', zone: 'tree', position: [-0.67, 1.12, -1.44], yaw: 0, scale: 1, variant: 3},
    {id: 'wh5', kind: 'gingerbread', theme: 'whimsical', zone: 'tree', position: [-0.39, 1.04, -1.42], yaw: 0.2, scale: 1.05, variant: 4},
    {id: 'wh6', kind: 'star_ornament', theme: 'whimsical', zone: 'tree', position: [-0.95, 0.93, -1.62], yaw: -0.5, scale: 1, variant: 0},
    {id: 'wh7', kind: 'bell', theme: 'whimsical', zone: 'tree', position: [-0.19, 0.91, -1.56], yaw: 0.4, scale: 1, variant: 1},
    {id: 'wh8', kind: 'bauble', theme: 'whimsical', zone: 'tree', position: [-0.77, 0.72, -1.34], yaw: -0.2, scale: 1.1, variant: 2},
    {id: 'wh9', kind: 'candy_cane', theme: 'whimsical', zone: 'tree', position: [-0.41, 0.71, -1.32], yaw: 0.2, scale: 1, variant: 3},
    {id: 'wh10', kind: 'stocking', theme: 'whimsical', zone: 'mantel', position: [0.58, 0.98, -1.78], yaw: FIREPLACE_YAW, scale: 1, variant: 0},
    {id: 'wh11', kind: 'stocking', theme: 'whimsical', zone: 'mantel', position: [0.85, 0.98, -1.68], yaw: FIREPLACE_YAW, scale: 1, variant: 1},
    {id: 'wh12', kind: 'stocking', theme: 'whimsical', zone: 'mantel', position: [1.12, 0.98, -1.59], yaw: FIREPLACE_YAW, scale: 1, variant: 2},
    {id: 'wh13', kind: 'candle', theme: 'whimsical', zone: 'mantel', position: [0.51, 1.29, -1.89], yaw: FIREPLACE_YAW, scale: 1, variant: 0, lit: true},
  ];

  const emberState = createStarterRoomState('classic');
  emberState.name = 'Candlelight Ember Lodge';
  emberState.lightMode = 'hearth';
  emberState.lightBrightness = 0.7;
  emberState.roomLighting = 'candle_hearth';
  emberState.ornaments = emberState.ornaments.map((o, idx) =>
    idx % 2 === 0 ? {...o, kind: idx < 8 ? 'bell' : 'candle', lit: true} : o
  );

  const presets: {state: HolidayRoomState; author: string; id: string}[] = [
    {id: 'preset-classic', state: classicState, author: 'Alpine Guild'},
    {id: 'preset-winter', state: winterState, author: 'Frost Studio'},
    {id: 'preset-whimsical', state: whimsicalState, author: 'Elf Workshop'},
    {id: 'preset-ember', state: emberState, author: 'Hearth Keeper'},
  ];

  return presets.map((p, idx) => ({
    id: p.id,
    name: p.state.name,
    author: p.author,
    theme: p.state.theme,
    ornamentCount: p.state.ornaments.length,
    createdAt: Date.now() - idx * 86400000,
    code: encodeRoomCode(p.state),
    isPreset: true,
  }));
}
