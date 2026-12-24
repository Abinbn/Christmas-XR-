import RAPIER from '@dimforge/rapier3d-simd-compat';
import * as xb from 'xrblocks';
import {HolidaySandbox} from './HolidaySandbox.ts';

document.addEventListener('DOMContentLoaded', () => {
  // The boot placeholder in index.html has done its job; hand #root to xrblocks.
  document.getElementById('app-loading')?.remove();

  const options = new xb.Options();
  options.setAppTitle('Hearth & Pine XR');
  options.setAppDescription(
    'Decorate a cozy alpine Christmas tree and fireplace with Rapier3D physics ornaments, unboxing crate, interactive hearth & candles, and dining guide.'
  );
  options.enableHands();
  options.hands.visualization = true;
  options.enableReticles();
  options.physics.RAPIER = RAPIER;
  options.physics.fps = 45;
  options.physics.worldStep = true;

  xb.add(new HolidaySandbox());
  void xb.init(options);
});
