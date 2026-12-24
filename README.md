# Christmas XR

[![CI](https://github.com/Abinbn/Christmas-XR-/actions/workflows/ci.yml/badge.svg)](https://github.com/Abinbn/Christmas-XR-/actions/workflows/ci.yml)

A WebXR Christmas decorating sandbox: an alpine cabin, a tree with real physics ornaments, hand tracking, and an AR passthrough toggle that puts the tree in your room.

![Christmas XR running in the browser](docs/screenshot.png)

**[Live demo](https://christmas-xr.vercel.app)** · Created by **Abinbn** and **VAW Technologies**. — desktop works with keyboard and mouse. Hand tracking and AR passthrough need a WebXR browser (a Quest headset, or Chrome on an AR-capable Android phone).

## What it does

Everything in the cabin is built and textured in code with Three.js: the plank walls and beams, the brick chimney, the rug, the tree, the fire, the dining set. No downloaded models, no texture files.

- **Decorate with physics.** Ten ornament types (glass bauble, frost icicle, brass star, candy cane, gingerbread, sleigh bell, pinecone, snowflake, stocking, hearth candle) and three tree toppers (star, crystal, bow). Each ornament is a Rapier3D rigid body, so it hangs from its branch, swings, and settles instead of snapping to a spot. Candles stand on the mantel and can be lit.
- **Hands or controllers.** Hand tracking is on by default with joint visualisation and reticles: pinch to grab an ornament and hang it. Controllers work the same way.
- **AR passthrough.** One toggle drops the cabin shell and decorates in your real room, with the tree and the fire left standing on your floor.
- **Themes.** Classic Festive, Winter Wonderland and Whimsical Workshop each repaint the ornaments, lights, ribbon, stockings and sparkles together, so the room changes character in one click rather than one ornament at a time.
- **Lighting.** Four fairy-light patterns (steady, twinkle, chase, hearth) with a brightness slider, plus three room lighting modes: full cabin, hanging lamp, or just the candles and the fire.
- **Shareable room codes.** The entire room — theme, topper, light mode, lighting mode, and every ornament's kind, theme, position, yaw, scale and variant — packs into a compact base64url payload. The URL is the room, so a decorated tree can be sent to someone. There is also a local gallery of saved rooms and a few curated presets to open and remix.
- **Spatial audio.** Carols are synthesised in Web Audio rather than loaded as files (Jingle Bells, Silent Night, Deck the Halls), and the fire and ornament chimes run through `PannerNode`s so they sit in the room around you.
- **Desktop controls.** WASD to move, drag to look, `C` to crouch, `Space` to jump, `F` to sit at the table.

## Run it locally

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build in dist/
npm run lint       # tsc --noEmit
npm test           # vitest unit tests (share-code codec)
```

Desktop testing needs no headset: open the dev server and you get the full sandbox with mouse and keyboard. To test hand tracking or passthrough you need a WebXR-capable browser on the target device.

## Tech stack

- TypeScript, Vite 8
- [xrblocks](https://www.npmjs.com/package/xrblocks) 0.25 for the XR session, hand tracking, reticles and spatial UI
- Three.js 0.186 for everything you see
- Rapier3D (SIMD-compat build) for ornament physics, stepped at 45 Hz
- Web Audio for the carols, the fire and the chimes

About 7,500 lines of TypeScript. The ornament manager is the heaviest piece: grabbing, anchor snapping, the damped pendulum that makes a bauble swing, and the rigid-body lifecycle.

Direct dependencies are kept to `three`, `xrblocks`, and Rapier, plus the three peers `xrblocks` *statically* imports in its own bundle (`lit`, `@pmndrs/uikit`, `@preact/signals-core` — pruning those breaks the build even though `src/` never imports them). Its remaining peers are optional (`peerDependenciesMeta`) and only loaded via dynamic `import()` for features this app doesn't use, so `openai`, `@google/genai`, MediaPipe, Spark, `three-mesh-bvh`, and `three-pathfinding` were pruned. `package-lock.json` is committed so installs are reproducible.

## SEO, social previews & performance

- **Social card:** `public/og-image.jpg` (1200×630 — a generated snowy winter-cabin scene with the tree and fireplace, branded “Christmas XR · by Abinbn & VAW Technologies”) is referenced by the Open Graph / Twitter meta in `index.html`, along with a canonical URL, JSON-LD structured data, `public/robots.txt`, `public/sitemap.xml`, `public/site.webmanifest`, and SVG/PNG favicons. The absolute URLs assume the production host `https://christmas-xr.vercel.app` — update them in `index.html`, `robots.txt`, and `sitemap.xml` if the domain changes. `?room=` share links are disallowed in `robots.txt` so crawlers index only the canonical root.
- **Bundling & lazy boot:** `vite.config.ts` splits `three`, `xrblocks`, and Rapier into separate long-lived vendor chunks; `vercel.json` serves hashed `/assets/*` as immutable for a year. `src/index.ts` is a tiny entry that paints the loading placeholder first, then dynamically imports xrblocks + Rapier + the cabin in parallel. There is no webfont request — the CSS uses a local system font stack (`Google Sans` when installed locally, otherwise the platform sans).
- **Headset & handset performance tiers** (`src/perf/deviceProfile.ts`): desktop / mobile-phone / low-end profiles pick a pixel-ratio cap, shadow-map size, anisotropy, sparkle pool, and physics rate (45 Hz desktop & headset browsers, 30 Hz handsets). On top of that, a runtime scaler in `HolidaySandbox.update()` watches the smoothed frame time and steps the pixel ratio down if a device keeps missing ~26 ms — paused while presenting in XR, where the headset runtime owns the framebuffer scale. To profile on a Quest: enable USB debugging, run `adb shell dumpsys gfxinfo`, or open `chrome://inspect` on the headset browser and watch the frame-time graph in the Performance panel.
- **First-run tutorial:** a one-time three-step toast sequence (`maybeShowFirstRunTutorial` in `src/HolidaySandbox.ts`, gated by a `localStorage` flag) teaches pinch-or-click-drag to grab, release-to-hang, and the basic movement keys. Stored-data keys from before the Christmas XR rename (`hearth_and_pine_*`, the `HPR1.` share-code prefix) are intentionally unchanged so saved rooms and shared links keep working.
- **CI:** `.github/workflows/ci.yml` runs typecheck, unit tests, and a production build (plus SEO-artifact spot checks) on every push and pull request.

## What I would do next

- **Undo/redo.** Placement is the whole game and there is no way back except picking ornaments off again.
- **Publish rooms properly.** The curated presets are baked into the bundle and saved rooms live in `localStorage`. A tiny backend behind the room codes would let people actually share and browse each other's trees.
