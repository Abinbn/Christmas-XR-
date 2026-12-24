import {
  type HolidayRoomState,
  type HolidayThemeId,
  type InstructionPaperData,
  type LightPattern,
  type OrnamentKind,
  type RoomLightingMode,
  type ThemePaletteConfig,
  type TopperKind,
} from './types.ts';

export const TREE_WORLD_POS = [-0.56, 0, -1.85] as const;
export const FIREPLACE_WORLD_POS = [0.86, 0, -2.02] as const;
export const FIREPLACE_YAW = -0.34;
export const STUDIO_CARD_POS = [1.46, 1.38, -1.05] as const;
export const STUDIO_CARD_YAW = -0.52;

export const BOX_WORLD_POS = [-1.58, 0, -1.32] as const;
export const BOX_YAW = 0.36;

export const DINING_TABLE_POS = [1.68, 0, 0.38] as const;
export const DINING_TABLE_YAW = -0.22;

// NOTE: the two legacy keys below intentionally keep their original
// 'hearth_and_pine_*' names — renaming them would wipe existing users'
// saved rooms and audio prefs. New keys use the current site name.
export const STORAGE_SAVED_ROOMS_KEY = 'hearth_and_pine_saved_rooms_v1';
export const STORAGE_AUDIO_PREFS_KEY = 'hearth_and_pine_audio_prefs_v1';
export const STORAGE_TUTORIAL_SEEN_KEY = 'christmas_xr_tutorial_seen_v1';

export const THEME_CONFIGS: Record<HolidayThemeId, ThemePaletteConfig> = {
  classic: {
    id: 'classic',
    label: 'Classic Festive',
    shortLabel: 'Classic',
    accentHex: '#e5b84b',
    ornamentColors: [0xb81d24, 0xd4a024, 0x1e6b3c, 0x9b1b30, 0xf2e3c6],
    metalColor: 0xe6bf55,
    lightColors: [0xffd28a, 0xffaa44, 0xff5a36, 0xffe8b8],
    ribbonColor: 0xb81d24,
    stockingColor: 0xa61c24,
    sparkleColor: 0xffd97d,
  },
  winter: {
    id: 'winter',
    label: 'Winter Wonderland',
    shortLabel: 'Winter',
    accentHex: '#8ed6ff',
    ornamentColors: [0x5ba4e5, 0xdce8f5, 0x3b6fa8, 0xa8d8ff, 0xf5faff],
    metalColor: 0xdce6f2,
    lightColors: [0xd6ecff, 0x89c4ff, 0xffffff, 0xa8e0ff],
    ribbonColor: 0x568cc7,
    stockingColor: 0x4b749f,
    sparkleColor: 0xbfe8ff,
  },
  whimsical: {
    id: 'whimsical',
    label: 'Whimsical Workshop',
    shortLabel: 'Whimsical',
    accentHex: '#64dfb8',
    ornamentColors: [0xe63946, 0x52d6a9, 0xf4a261, 0xffd166, 0x9b5de5],
    metalColor: 0xf4c55b,
    lightColors: [0xff4d6d, 0x4cc9f0, 0x52d6a9, 0xffd166],
    ribbonColor: 0xe63946,
    stockingColor: 0x2f9c7e,
    sparkleColor: 0xffe066,
  },
};

export interface OrnamentCatalogItem {
  kind: OrnamentKind;
  label: string;
  icon: string;
  preferredZone: 'tree' | 'mantel';
  isHanging: boolean;
}

export const ORNAMENT_CATALOG: OrnamentCatalogItem[] = [
  {kind: 'bauble', label: 'Glass Bauble', icon: 'circle', preferredZone: 'tree', isHanging: true},
  {kind: 'icicle', label: 'Frost Icicle', icon: 'ac_unit', preferredZone: 'tree', isHanging: true},
  {kind: 'star_ornament', label: 'Brass Star', icon: 'star', preferredZone: 'tree', isHanging: true},
  {kind: 'candy_cane', label: 'Candy Cane', icon: 'candy', preferredZone: 'tree', isHanging: true},
  {kind: 'gingerbread', label: 'Gingerbread', icon: 'cookie', preferredZone: 'tree', isHanging: true},
  {kind: 'bell', label: 'Sleigh Bell', icon: 'notifications', preferredZone: 'tree', isHanging: true},
  {kind: 'pinecone', label: 'Pinecone', icon: 'park', preferredZone: 'tree', isHanging: true},
  {kind: 'snowflake', label: 'Snowflake', icon: 'severe_cold', preferredZone: 'tree', isHanging: true},
  {kind: 'stocking', label: 'Stocking', icon: 'checkroom', preferredZone: 'mantel', isHanging: true},
  {kind: 'candle', label: 'Hearth Candle', icon: 'candle', preferredZone: 'mantel', isHanging: false},
];

export const TOPPER_CATALOG: {kind: TopperKind; label: string; icon: string}[] = [
  {kind: 'star', label: 'Star', icon: 'star'},
  {kind: 'crystal', label: 'Crystal', icon: 'diamond'},
  {kind: 'ribbon', label: 'Bow', icon: 'redeem'},
];

export const LIGHT_PATTERNS: {mode: LightPattern; label: string}[] = [
  {mode: 'twinkle', label: 'Twinkle'},
  {mode: 'steady', label: 'Steady'},
  {mode: 'chase', label: 'Chase'},
  {mode: 'hearth', label: 'Hearth'},
];

export const ROOM_LIGHTING_MODES: {mode: RoomLightingMode; label: string; shortLabel: string}[] = [
  {mode: 'cabin_full', label: 'Full Room Light', shortLabel: 'Full Room'},
  {mode: 'hanging_lamp', label: 'Center Hanging Lamp', shortLabel: 'Hanging Lamp'},
  {mode: 'candle_hearth', label: 'Candle & Firelight', shortLabel: 'Candle & Fire'},
];

export const INSTRUCTION_PAPERS: InstructionPaperData[] = [
  {
    id: 'paper-ornaments',
    title: 'Tree & Box Decorating',
    subtitle: 'Drag, Drop & Physics',
    accentHex: '#d4383f',
    items: [
      {name: 'Cardboard Box', keybind: 'Click / Pinch Lid', tip: 'Open the ornament crate by the tree to reveal extra ornaments.'},
      {name: 'Hang Anywhere', keybind: 'Drag -> Release on Tree', tip: 'Raycasting places ornaments on any pine bough with live sway.'},
      {name: 'Physical Drop', keybind: 'Release in Open Air', tip: 'Rapier3D gravity drops ornaments onto the table, rug, or box.'},
    ],
  },
  {
    id: 'paper-stockings',
    title: 'Stockings & Gifts',
    subtitle: 'Mantel Pockets',
    accentHex: '#2f855a',
    items: [
      {name: 'Hearth Stocking', keybind: 'Hang >= 1 on Mantel', tip: 'Hang at least one stocking on the mantel garland hooks.'},
      {name: 'Tuck Gifts Inside', keybind: 'Drag -> Stocking Cuff', tip: 'Drop small baubles, candy canes, or gingerbread into a stocking!'},
      {name: 'Brush & Sway', keybind: 'Hover or Hand Touch', tip: 'Pass hands or cursor near hanging decor for musical tinkles.'},
    ],
  },
  {
    id: 'paper-hearth',
    title: 'Candles, Fire & Lights',
    subtitle: 'Interactive Hearth',
    accentHex: '#d97706',
    items: [
      {name: 'Hearth Candle', keybind: 'Touch / Click Wick Tip', tip: 'Touch the tip of any candle to light or snuff the flame.'},
      {name: 'Fireplace Logs', keybind: 'Click / Touch Fire', tip: 'Stoke the embers between Cozy, Crackling, and Roaring flames.'},
      {name: 'Room Mood', keybind: 'Settings -> Room Light', tip: 'Switch Full Cabin, Center Hanging Lamp, or Candlelight Only.'},
    ],
  },
  {
    id: 'paper-controls',
    title: 'Movement & Dining POV',
    subtitle: 'Cabin Controls',
    accentHex: '#3b82f6',
    items: [
      {name: 'Move & Look', keybind: 'WASD + Right-Drag', tip: 'Walk around the cabin or drag to orbit your view.'},
      {name: 'Crouch & Jump', keybind: 'C / Ctrl & Space', tip: 'Crouch down to inspect gifts or jump up to reach high boughs.'},
      {name: 'Sit in Chair', keybind: 'Click Chair / F Key', tip: 'Take a seat at the dining table to admire the tree & hearth.'},
    ],
  },
];

export function createStarterRoomState(theme: HolidayThemeId = 'classic'): HolidayRoomState {
  return {
    version: 1,
    name: 'Alpine Hearth Starter',
    theme,
    topper: theme === 'winter' ? 'crystal' : theme === 'whimsical' ? 'ribbon' : 'star',
    lightMode: 'twinkle',
    lightBrightness: 0.85,
    roomLighting: 'cabin_full',
    ornaments: [
      // Tree ornaments arranged around the front-facing arc
      {id: 'st-1', kind: 'bauble', theme, zone: 'tree', position: [-0.56, 1.56, -1.59], yaw: 0.1, scale: 1, variant: 0},
      {id: 'st-2', kind: 'star_ornament', theme, zone: 'tree', position: [-0.82, 1.34, -1.62], yaw: -0.3, scale: 1, variant: 1},
      {id: 'st-3', kind: 'bell', theme, zone: 'tree', position: [-0.31, 1.31, -1.58], yaw: 0.35, scale: 1, variant: 2},
      {id: 'st-4', kind: 'bauble', theme, zone: 'tree', position: [-0.67, 1.12, -1.44], yaw: -0.1, scale: 1.05, variant: 3},
      {id: 'st-5', kind: 'candy_cane', theme, zone: 'tree', position: [-0.39, 1.04, -1.42], yaw: 0.25, scale: 1, variant: 0},
      {id: 'st-6', kind: 'pinecone', theme, zone: 'tree', position: [-0.96, 0.94, -1.64], yaw: -0.5, scale: 1, variant: 1},
      {id: 'st-7', kind: 'snowflake', theme, zone: 'tree', position: [-0.18, 0.91, -1.56], yaw: 0.5, scale: 1, variant: 2},
      {id: 'st-8', kind: 'bauble', theme, zone: 'tree', position: [-0.78, 0.72, -1.34], yaw: -0.2, scale: 1.1, variant: 4},
      {id: 'st-9', kind: 'gingerbread', theme, zone: 'tree', position: [-0.41, 0.71, -1.32], yaw: 0.18, scale: 1, variant: 0},
      {id: 'st-10', kind: 'icicle', theme, zone: 'tree', position: [-0.58, 0.88, -1.34], yaw: 0, scale: 1, variant: 1},
      // Fireplace mantel stockings & candles (placed cleanly on timber mantel in front of chimney stone)
      {id: 'st-11', kind: 'stocking', theme, zone: 'mantel', position: [0.58, 0.98, -1.78], yaw: FIREPLACE_YAW, scale: 1, variant: 0},
      {id: 'st-12', kind: 'stocking', theme, zone: 'mantel', position: [0.85, 0.98, -1.68], yaw: FIREPLACE_YAW, scale: 1, variant: 1},
      {id: 'st-13', kind: 'stocking', theme, zone: 'mantel', position: [1.12, 0.98, -1.59], yaw: FIREPLACE_YAW, scale: 1, variant: 2},
      {id: 'st-14', kind: 'candle', theme, zone: 'mantel', position: [0.51, 1.29, -1.89], yaw: FIREPLACE_YAW, scale: 1, variant: 0, lit: true},
      {id: 'st-15', kind: 'candle', theme, zone: 'mantel', position: [1.16, 1.29, -1.67], yaw: FIREPLACE_YAW, scale: 1, variant: 1, lit: false},
    ],
  };
}
