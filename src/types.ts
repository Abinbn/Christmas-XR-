import * as THREE from 'three';

export type HolidayThemeId = 'classic' | 'winter' | 'whimsical';

export type OrnamentKind =
  | 'bauble'
  | 'icicle'
  | 'star_ornament'
  | 'candy_cane'
  | 'gingerbread'
  | 'bell'
  | 'pinecone'
  | 'snowflake'
  | 'stocking'
  | 'candle';

export type TopperKind = 'star' | 'crystal' | 'ribbon';

export type LightPattern = 'steady' | 'twinkle' | 'chase' | 'hearth';

export type RoomLightingMode = 'cabin_full' | 'hanging_lamp' | 'candle_hearth';

export type PlacementZone = 'tree' | 'mantel' | 'stocking' | 'table' | 'box' | 'free';

export type PlayerPoseMode = 'standing' | 'crouching' | 'sitting';

export interface PlacedOrnamentData {
  id: string;
  kind: OrnamentKind;
  theme: HolidayThemeId;
  zone: PlacementZone;
  position: [number, number, number];
  yaw: number;
  scale: number;
  variant: number;
  lit?: boolean;
}

export interface HolidayRoomState {
  version: number;
  name: string;
  theme: HolidayThemeId;
  topper: TopperKind;
  lightMode: LightPattern;
  lightBrightness: number;
  roomLighting?: RoomLightingMode;
  ornaments: PlacedOrnamentData[];
}

export interface SavedRoomEntry {
  id: string;
  name: string;
  author: string;
  theme: HolidayThemeId;
  ornamentCount: number;
  createdAt: number;
  code: string;
  isPreset?: boolean;
}

export interface AnchorPoint {
  id: string;
  zone: 'tree' | 'mantel';
  /** Support hanging vs upright sitting (e.g. candles sit upright on mantel) */
  anchorType: 'hang' | 'ledge';
  position: THREE.Vector3;
  normal: THREE.Vector3;
}

export interface ThemePaletteConfig {
  id: HolidayThemeId;
  label: string;
  shortLabel: string;
  accentHex: string;
  ornamentColors: number[];
  metalColor: number;
  lightColors: number[];
  ribbonColor: number;
  stockingColor: number;
  sparkleColor: number;
}

export interface InstructionPaperData {
  id: string;
  title: string;
  subtitle: string;
  accentHex: string;
  items: {name: string; keybind: string; tip: string}[];
}
