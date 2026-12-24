import {getDeviceProfile} from './perf/deviceProfile.ts';

/**
 * Lazy boot: this entry chunk is tiny, so the browser can parse the HTML,
 * paint the loading placeholder in index.html, and only then download the
 * heavyweight pieces (xrblocks, Rapier physics, the whole cabin) in
 * parallel. Previously all of those were static imports, blocking first
 * paint behind ~4 MB of JS download+parse on every cold visit.
 */
async function boot(): Promise<void> {
  const loadingEl = document.getElementById('app-loading');
  const setLoadingText = (text: string) => {
    const el = loadingEl ?? document.getElementById('app-loading');
    if (el) el.querySelector('p')!.textContent = text;
  };

  setLoadingText('🎄 Loading Christmas XR…');
  const [xb, rapierModule, sandboxModule] = await Promise.all([
    import('xrblocks'),
    import('@dimforge/rapier3d-simd-compat'),
    import('./HolidaySandbox.ts'),
  ]);

  setLoadingText('🛠 Hanging the ornaments…');
  const options = new xb.Options();
  options.setAppTitle('Christmas XR');
  options.setAppDescription(
    'Decorate a cozy alpine Christmas tree and fireplace with Rapier3D physics ornaments, unboxing crate, interactive hearth & candles, and dining guide. Created by Abinbn and VAW Technologies.',
  );
  options.enableHands();
  options.hands.visualization = true;
  options.enableReticles();
  options.physics.RAPIER = rapierModule.default;
  // Handsets / low-end devices step physics at 30 Hz; desktop and headset
  // browsers keep the smoother 45 Hz (see src/perf/deviceProfile.ts).
  options.physics.fps = getDeviceProfile().physicsFps;
  options.physics.worldStep = true;

  // The scene is about to mount over #root — retire the placeholder.
  document.getElementById('app-loading')?.remove();
  xb.add(new sandboxModule.HolidaySandbox());
  void xb.init(options);
}

document.addEventListener('DOMContentLoaded', () => {
  boot().catch((error) => {
    console.error('Christmas XR failed to load:', error);
    const el = document.getElementById('app-loading');
    if (el) {
      el.querySelector('p')!.textContent =
        '🎄 Christmas XR could not be loaded. Please check your connection and reload.';
    }
  });
});
