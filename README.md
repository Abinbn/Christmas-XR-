# Hearth & Pine XR

A WebXR Christmas decorating sandbox: an alpine cabin, a tree with real physics ornaments, hand tracking, and an AR passthrough toggle that puts the tree in your room.

![Hearth & Pine XR running in the browser](docs/screenshot.png)

**[Live demo](https://christmas-xr.vercel.app)** — desktop works with keyboard and mouse. Hand tracking and AR passthrough need a WebXR browser (a Quest headset, or Chrome on an AR-capable Android phone).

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
```

Desktop testing needs no headset: open the dev server and you get the full sandbox with mouse and keyboard. To test hand tracking or passthrough you need a WebXR-capable browser on the target device.

## Tech stack

- TypeScript, Vite 8
- [xrblocks](https://www.npmjs.com/package/xrblocks) 0.25 for the XR session, hand tracking, reticles and spatial UI
- Three.js 0.186 for everything you see
- Rapier3D (SIMD-compat build) for ornament physics, stepped at 45 Hz
- Web Audio for the carols, the fire and the chimes

About 7,500 lines of TypeScript. The ornament manager is the heaviest piece: grabbing, anchor snapping, the damped pendulum that makes a bauble swing, and the rigid-body lifecycle.

`package.json` still carries dependencies from the template this started as — `lit`, `@pmndrs/uikit`, `@sparkjsdev/spark`, `@mediapipe/tasks-audio`, `@mediapipe/tasks-vision`, `openai`, `three-mesh-bvh`, `three-pathfinding` and `@google/genai` are not imported anywhere in `src/`. Worth pruning.

## What I would do next

- **Undo/redo.** Placement is the whole game and there is no way back except picking ornaments off again.
- **Prune the dependencies.** Half of what is installed is never imported, and it all has to install before anyone can run this.
- **A headset performance pass.** Ornament physics, sparkles and the fire all run per frame; on a standalone headset that is the first thing to measure.
- **Publish rooms properly.** The curated presets are baked into the bundle and saved rooms live in `localStorage`. A tiny backend behind the room codes would let people actually share and browse each other's trees.
- **Teach the hands.** Pinch-to-grab is not obvious the first time. A short first-run prompt would save people the discovery phase.
