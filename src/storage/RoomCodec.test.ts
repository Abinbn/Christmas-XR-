import {afterEach, describe, expect, it, vi} from 'vitest';
import {createStarterRoomState} from '../constants.ts';
import {
  decodeRoomCode,
  encodeRoomCode,
  extractRoomCodeFromInput,
  getCuratedShowcaseRooms,
  loadSavedRooms,
} from './RoomCodec.ts';

/** Build an HPR1 code by hand, the way a tampered/shared URL would arrive. */
function handCode(payload: unknown): string {
  const json = JSON.stringify(payload);
  const b64 = Buffer.from(json, 'utf-8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `HPR1.${b64}`;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('encodeRoomCode / decodeRoomCode round-trip', () => {
  it('preserves theme, topper, lights, and every ornament', () => {
    const state = createStarterRoomState('winter');
    state.name = 'My Tree';
    const decoded = decodeRoomCode(encodeRoomCode(state));

    expect(decoded).not.toBeNull();
    expect(decoded?.name).toBe('My Tree');
    expect(decoded?.theme).toBe('winter');
    expect(decoded?.topper).toBe('crystal');
    expect(decoded?.lightMode).toBe('twinkle');
    expect(decoded?.roomLighting).toBe('cabin_full');
    expect(decoded?.ornaments).toHaveLength(state.ornaments.length);
    // Positions are stored at millimetre precision (x1000) — exact for fixtures.
    expect(decoded?.ornaments[0].kind).toBe('bauble');
    expect(decoded?.ornaments[0].position).toEqual(state.ornaments[0].position);
    // Lit and unlit candles survive the packed-variant encoding, in order.
    const candles = decoded?.ornaments.filter((o) => o.kind === 'candle');
    expect(candles?.map((o) => o.lit)).toEqual([true, false]);
  });

  it('round-trips the curated presets', () => {
    for (const preset of getCuratedShowcaseRooms()) {
      expect(preset.code.startsWith('HPR1.')).toBe(true);
      const decoded = decodeRoomCode(preset.code);
      expect(decoded?.ornaments.length).toBeGreaterThan(0);
      expect(decoded?.name).toBe(preset.name);
    }
  });
});

describe('decodeRoomCode rejects malformed input', () => {
  it('returns null for empty/garbage/wrong-version codes', () => {
    expect(decodeRoomCode('')).toBeNull();
    expect(decodeRoomCode('not-a-room-code')).toBeNull();
    expect(decodeRoomCode('HPR1.%%%not-base64%%%')).toBeNull();
    expect(decodeRoomCode(handCode({v: 99, o: []}))).toBeNull();
    expect(decodeRoomCode(handCode({v: 1}))).toBeNull();
    expect(decodeRoomCode(handCode('just a string'))).toBeNull();
  });

  it('skips ornament tuples with non-numeric or non-finite entries (no NaN leaks)', () => {
    const decoded = decodeRoomCode(
      handCode({
        v: 1,
        n: 'Tampered',
        o: [
          [0, 0, 0, -560, 1560, -1590, 10, 100, 0], // valid bauble
          [1, 0, 0, 'x', 1000, -1000, 0, 100, 0], // non-numeric x
          [1, 0, 0, null, 1000, -1000, 0, 100, 0], // null x
          [1, 0, 0, 9e999, 1000, -1000, 0, 100, 0], // Infinity x (JSON -> null in practice)
          [1, 0, 0], // too short
          'junk',
        ],
      }),
    );
    expect(decoded?.ornaments).toHaveLength(1);
    expect(decoded?.ornaments[0].position.every(Number.isFinite)).toBe(true);
  });

  it('clamps out-of-range positions, scales, and brightness', () => {
    const decoded = decodeRoomCode(
      handCode({v: 1, lb: 9999, o: [[0, 0, 0, 999999, -500, 999999, 999999, 9999, 0]]}),
    );
    expect(decoded?.lightBrightness).toBe(1);
    const [o] = decoded?.ornaments ?? [];
    expect(o.position).toEqual([4, 0, 2]);
    expect(o.scale).toBe(2);
    expect(Number.isFinite(o.yaw)).toBe(true);
  });
});

describe('extractRoomCodeFromInput', () => {
  it('pulls ?room= out of a full share URL and passes bare codes through', () => {
    const code = encodeRoomCode(createStarterRoomState());
    expect(extractRoomCodeFromInput(`https://example.com/?room=${code}`)).toBe(code);
    expect(extractRoomCodeFromInput(`  ${code}  `)).toBe(code);
    expect(extractRoomCodeFromInput('')).toBe('');
  });
});

describe('loadSavedRooms', () => {
  it('returns [] when storage is empty, corrupt, or has no usable entries', () => {
    const stub = (value: string | null) =>
      vi.stubGlobal('localStorage', {getItem: () => value});
    stub(null);
    expect(loadSavedRooms()).toEqual([]);
    stub('{{{not json');
    expect(loadSavedRooms()).toEqual([]);
    stub(JSON.stringify([{id: 1}, null, {id: 'a', code: 'HPR1.x'}]));
    expect(loadSavedRooms()).toEqual([{id: 'a', code: 'HPR1.x'}]);
  });
});
