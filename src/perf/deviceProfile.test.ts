import {describe, expect, it} from 'vitest';
import {detectDeviceTier, profileForTier} from './deviceProfile.ts';

const DESKTOP_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const PHONE_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const HEADSET_UA =
  'Mozilla/5.0 (Linux; Android 12; Quest 3) AppleWebKit/537.36 Chrome/120 Safari/537.36';

describe('detectDeviceTier', () => {
  it('classifies a desktop browser as desktop', () => {
    expect(
      detectDeviceTier({userAgent: DESKTOP_UA, hardwareConcurrency: 16, touchPoints: 0}),
    ).toBe('desktop');
  });

  it('classifies phones (handsets) as mobile', () => {
    expect(detectDeviceTier({userAgent: PHONE_UA, hardwareConcurrency: 8})).toBe('mobile');
    expect(detectDeviceTier({userAgent: DESKTOP_UA, mobileHint: true})).toBe('mobile');
    expect(
      detectDeviceTier({
        userAgent: DESKTOP_UA,
        touchPoints: 5,
        screenWidth: 390,
        screenHeight: 844,
      }),
    ).toBe('mobile');
  });

  it('keeps a capable headset browser at desktop tier pre-session', () => {
    expect(
      detectDeviceTier({
        userAgent: HEADSET_UA,
        hardwareConcurrency: 8,
        deviceMemoryGb: 12,
        screenWidth: 2064,
        screenHeight: 2208,
      }),
    ).toBe('desktop');
  });

  it('drops weak hardware and save-data mode to low on any form factor', () => {
    expect(detectDeviceTier({userAgent: DESKTOP_UA, hardwareConcurrency: 4})).toBe('low');
    expect(detectDeviceTier({userAgent: PHONE_UA, deviceMemoryGb: 2})).toBe('low');
    expect(detectDeviceTier({userAgent: DESKTOP_UA, saveData: true})).toBe('low');
  });
});

describe('profileForTier', () => {
  it('gives desktop full quality and reduced tiers smaller budgets', () => {
    const desktop = profileForTier('desktop');
    expect(desktop.physicsFps).toBe(45);
    expect(desktop.sparklePoolSize).toBe(110);
    expect(desktop.maxPixelRatio).toBe(1.5);

    const mobile = profileForTier('mobile');
    expect(mobile.physicsFps).toBe(30);
    expect(mobile.sparklePoolSize).toBeLessThan(desktop.sparklePoolSize);
    expect(mobile.shadowMapSize).toBe(256);
  });
});
