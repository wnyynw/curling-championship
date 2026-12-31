# Curling Championship 3D — 10-End Duel

A complete 3D curling game as static files under `game/` — Three.js is
vendored at `game/vendor/three.min.js`, so it runs offline with no build
step and no network request. Serve `game/` with any static server (or open
`game/index.html`) in a modern browser, desktop or mobile.
`node main.ts` hands the entry in: it copies `game/` and `screenshots/` to
`/output` (locally `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`.

## The arena (Three.js)

- Standard sheet with **houses at both ends** (blue / white / red rings),
  hog lines, back lines, tee and centre lines, painted into a procedural
  ice texture with pebble grain and skate scratches; clearcoat physical
  material gives the ice its reflective sheen under the lights.
- **Granite stones** (lathe-turned profile, speckled granite texture) with
  coloured caps and **metal handles** (steel posts and bolt).
- Arena atmosphere: tiered stands with a crowd, advertising boards,
  overhead light rigs, spotlights with soft shadows, and distance fog.
- Cameras: **45° broadcast view** (gently dollies with the sliding stone),
  **top view**, and a **follow camera** that chases the stone — all smoothly
  interpolated, switchable at any time.

## Physics (custom engine, sub-stepped — no tunnelling or overlap)

- Sliding friction; launch speed from throw power.
- **Spin / curl**: clockwise or counter-clockwise rotation bends the stone
  sideways, more as it slows down, with spin decay — curl around guards.
- **Stone collisions**: near-elastic equal-mass impacts that change direction
  and speed, with spin transfer through tangential friction.
- **Sweeping**: hold SPACE / the button / the ice while your stone slides —
  friction drops (farther) and the line straightens. Ice-spray particles,
  brooms, and a sliding-noise sound that tracks stone speed.
- Hog-line rule (untouched stone stopping short is removed), stones leaving
  the sheet are out, shot-stone marker ring, collision sparks and clacks.

## Match system

- **Modes**: Vs AI (Rookie / Club / Champion), **2-player hotseat**, and
  **Practice with undo**.
- Full **10-end match**, 8 stones per team per end, alternating throws,
  standard scoring (only the closest stone's team scores, one point per
  stone beating the opponent's best), blank ends, hammer rotation,
  automatic end/match finish and winner announcement.
- Live scoreboard (all 10 ends + totals), current end, stones remaining
  for both teams, hammer indicator.
- Tactical AI: reads the house and picks draws, takeouts, guards, freezes
  or drawing for two; plans its aim by simulating the curl; its sweepers
  judge the weight and sweep only when the stone looks short.

## Controls

- **Direction / power / spin** sliders, CW/CCW spin buttons, a throw-weight
  meter (guard / draw / hit / takeout zones), dotted aim preview including
  curl, and a **THROW** launch button. Dragging on the ice also aims.
- Keyboard: `A/D` direction, `W/S` power, `Q/E` spin, `Enter` throw,
  hold `Space` to sweep, `U` undo (practice). Mouse and touch supported.
- Start menu with mode + AI level, restart button, sound toggle
  (slide noise, collision clacks, match prompts).

## Verification

Automated browser tests (headless Chrome): a full simulated 10-end match
(160 stones) completes with correct scoring and hammer rotation; planned
draws land within ~2px of target across spin settings; practice throw +
undo verified through the actual UI; zero page errors.
`game/index.html?demo=1|2|3` (plus `&view=top|follow`) loads the staged scenes
used for the screenshots.

## Files

- `main.ts` — hand-in program (copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`).
- `game/index.html` — the page: arena stage, controls and scoreboard.
- `game/src/config.js` — sheet constants, match state, helpers, sound.
- `game/src/scene.js` — Three.js arena, ice, houses, granite stones,
  brooms, particles and slide trails.
- `game/src/physics.js` — friction, curl, collisions, sweeping, shot
  simulation and aim planning.
- `game/src/match.js` — 10-end match flow, scoring, hammer, tactical AI.
- `game/src/input.js` — direction/power/spin, throw and sweep input.
- `game/src/ui.js` — turn banner, stones remaining, scoreboard.
- `game/src/main.js` — cameras, render sync, main loop, demo scenes.
- `game/vendor/three.min.js` — vendored Three.js (r128, MIT).
- `vendor/makefun-game.ts` — the competition kit's dossier library, unchanged.
- `screenshots/` — four gameplay screenshots; `1-cover.jpg` is the cover.
- `LICENSE` — MIT license.

[![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
![rank](https://make.fun/badge/best-curling-game-20261228-2125/wnyynw/curling-championship/rank.svg)
![reward](https://make.fun/badge/best-curling-game-20261228-2125/wnyynw/curling-championship/reward.svg)

Entered in the make.fun bounty: https://make.fun/bounty/best-curling-game-20261228-2125
