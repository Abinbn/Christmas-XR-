/**
 * Device capability tiers driving every quality knob in the app
 * (pixel-ratio cap, shadow size, anisotropy, sparkle pool, physics fps).
 *
 * Tiers:
 *  - 'desktop' — full quality (pixel ratio ≤ 1.5, 45 Hz physics, full FX)
 *  - 'mobile'  — phones/tablets ("handsets"): touch + small screen, or a
 *                `mobile` userAgentData hint. Reduced pixel ratio / shadows,
 *                smaller FX pool, 30 Hz physics.
 *  - 'low'     — any form factor with very weak hardware signals (≤4 cores,
 *                ≤2 GB reported memory, save-data mode, software GL is
 *                handled separately at the renderer). Same reduced settings
 *                as mobile, plus the runtime adaptive pixel-ratio backstop.
 *
 * Standalone XR headsets (Quest etc.) report as Android + no touch screen
 * and typically ≥8 cores with a fast GPU, landing in 'desktop' here — which
 * is correct pre-session, since inside an immersive session the WebXR
 * runtime owns the framebuffer scale and the adaptive scaler below pauses.
 */

export type DeviceTier = 'desktop' | 'mobile' | 'low';

export interface DeviceProfile {
  tier: DeviceTier;
  isMobile: boolean;
  /** Rapier step rate chosen at boot (src/index.ts). */
  physicsFps: number;
  /** Sparkle particle pool size (src/fx/SparkleSystem.ts). */
  sparklePoolSize: number;
  /** Renderer pixel-ratio ceiling before the adaptive scaler takes over. */
  maxPixelRatio: number;
  /** Directional shadow-map edge length in px. */
  shadowMapSize: number;
  /** Texture anisotropy ceiling. */
  maxAnisotropy: number;
}

export interface DeviceSignals {
  userAgent: string;
  mobileHint?: boolean;
  hardwareConcurrency?: number;
  /** GB, from navigator.deviceMemory where available (Chromium). */
  deviceMemoryGb?: number;
  touchPoints?: number;
  screenWidth?: number;
  screenHeight?: number;
  /** navigator.connection.saveData */
  saveData?: boolean;
}

const MOBILE_UA = /Android|iPhone|iPad|iPod|Mobile|Tablet/i;
// Standalone headset browsers (Quest, Pico, Vision Pro…) also send an
// Android UA, but they are not handsets: full tier pre-session is correct,
// and inside an immersive session the XR runtime owns the framebuffer.
const HEADSET_UA = /Quest|Oculus|Vision Pro|Pico|HoloLens|GearVR/i;

export function detectDeviceTier(signals: DeviceSignals): DeviceTier {
  const cores = signals.hardwareConcurrency ?? 8;
  const memory = signals.deviceMemoryGb ?? 8;
  const isHeadsetBrowser = HEADSET_UA.test(signals.userAgent);
  const isMobile =
    !isHeadsetBrowser &&
    (signals.mobileHint === true ||
    MOBILE_UA.test(signals.userAgent) ||
    // Touch-first devices with a phone/tablet-sized short edge.
    ((signals.touchPoints ?? 0) > 0 &&
      Math.min(signals.screenWidth ?? 9999, signals.screenHeight ?? 9999) <= 820));

  if (signals.saveData || cores <= 4 || memory <= 2) return 'low';
  if (isMobile) return 'mobile';
  return 'desktop';
}

export function profileForTier(tier: DeviceTier): DeviceProfile {
  const reduced = tier !== 'desktop';
  return {
    tier,
    isMobile: tier === 'mobile',
    physicsFps: reduced ? 30 : 45,
    sparklePoolSize: tier === 'low' ? 40 : tier === 'mobile' ? 60 : 110,
    maxPixelRatio: reduced ? 1.25 : 1.5,
    shadowMapSize: reduced ? 256 : 512,
    maxAnisotropy: reduced ? 2 : 4,
  };
}

let cached: DeviceProfile | null = null;

/** Profile from the live browser environment (computed once, then cached). */
export function getDeviceProfile(): DeviceProfile {
  if (cached) return cached;
  const nav = typeof navigator !== 'undefined' ? navigator : ({} as Navigator);
  const uaData = (nav as Navigator & {userAgentData?: {mobile?: boolean}}).userAgentData;
  cached = profileForTier(
    detectDeviceTier({
      userAgent: nav.userAgent ?? '',
      mobileHint: uaData?.mobile,
      hardwareConcurrency: nav.hardwareConcurrency,
      deviceMemoryGb: (nav as Navigator & {deviceMemory?: number}).deviceMemory,
      touchPoints: nav.maxTouchPoints,
      screenWidth: typeof screen !== 'undefined' ? screen.width : undefined,
      screenHeight: typeof screen !== 'undefined' ? screen.height : undefined,
      saveData: (nav as Navigator & {connection?: {saveData?: boolean}}).connection?.saveData,
    }),
  );
  return cached;
}

/** Test hook: forget the cached profile so the next call re-detects. */
export function resetDeviceProfileCache(): void {
  cached = null;
}
