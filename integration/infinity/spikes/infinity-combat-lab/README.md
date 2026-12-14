# Relay Trial combat lab

Relay Trial is a short local gameplay prototype toward P1. It uses an orthographic Babylon.js arena and an engine-independent fixed-tick simulation. The same trial also runs through a Canvas renderer when WebGL2 is unavailable.

The default scene is the [Covenant and Awakening Journey](../../docs/infinity/LIVING_INTELLIGENCE.md). Either opening choice leads to the same gameplay. Drag or use WASD or arrow keys to move. Fighting and absorbing energy in range are automatic. Follow the gravity passage into the miniature system, reach Measure, and route the relay to the archive gate. Recover Record 019 and return to Origin. Use the record to tune the seven nodes, then cross the hidden passage to First Horizon. Explore the frontier from shelter and approach portals or echoes to reveal contextual controls. The local journal resumes from the last supported checkpoint. Add `?mode=trial` to open the standalone guardian practice. Get close to the guardian and use **Pulse** or Space. Move or use **Dash** or Shift when the guardian marks the blast area. The guardian attacks faster below half health. The practice encounter ends in a victory or defeat screen with a fresh retry.

## Build and verify

Run from this directory.

```sh
npm ci
npm run check
npm test
npm run build
python3 -m http.server 3098 --bind 127.0.0.1 --directory dist
```

Open `http://127.0.0.1:3098/`. From the repository root, run `QU4RTER_CHROMIUM=/usr/bin/chromium node spikes/infinity-combat-lab/browser-check.mjs` after installing the repository's Playwright dependencies. Set `INFINITY_COMBAT_URL` to use another local server.

For a single file that opens directly on a desktop, build the Canvas-only mode and inline the result.

```sh
npx vite build --mode standalone --outDir /tmp/infinity-combat-standalone --emptyOutDir --base=./
node standalone.mjs /tmp/infinity-combat-standalone /tmp/INFINITY-Relay-Trial.html
```

Serve the standalone output as a separate local HTML route and pass that URL via `INFINITY_COMBAT_STANDALONE_URL` to verify that the page needs no additional requests. Run `node spikes/infinity-combat-lab/journey-browser-check.mjs` with the same environment to exercise the authored Journey. The browser check uses Chromium with software WebGL, and a touch viewport with WebGL disabled to verify the fallback. See the [combat lab record](../../docs/infinity/LIVING_INTELLIGENCE.md) for scope and results.
