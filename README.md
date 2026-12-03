# make-fun-racing-game-01

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/syarifuddin14okt-svg/make-fun-racing-game-01/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/syarifuddin14okt-svg/make-fun-racing-game-01/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Sunset Coast Grand Prix: a complete top-down arcade racing game that plays
offline in a desktop browser from static files. You start last on the grid
of a coastal circuit — sea on one side, grandstand on the other — and race
three laps against three AI drivers. Stay on the asphalt: the grass is
slow, the kerbs bite, and the last lap is where races are won.

## How to play

- **WASD / arrows** — drive (up accelerates, down brakes and reverses)
- **Mouse** — click START RACE on the title screen
- **Enter** — start the race, or skip the lights once they are counting down
- **P** — pause · **M** — mute · **R** — restart from the grid · **T** — title screen

## The rules that matter

- **3 laps, 4 drivers.** First across the line after lap three wins; the
  results table ranks by finish time, then by progress.
- **A lap only counts** when you have passed all eight checkpoints in
  order and then crossed the line, so cutting the track cannot steal a lap.
- **Off the asphalt** the grip falls and the drag rises: the grass
  punishes a cut corner without ending the race.
- **Drift** through corners and you will see it in tyre marks and hear it
  as a skid; bump a rival and sparks fly, and both cars lose speed.
- **The AI** follows its own racing line with its own pace — MIRA, BIMO
  and SARI lift for the car ahead instead of ramming it, and ease off when
  they are far in front, so the pack stays a race.
- **The HUD** shows the lap counter, your position, the race clock, your
  best lap, a live speed readout in km/h, and a minimap with every car.

## Run it locally

```sh
node serve.ts            # serves game/ at http://localhost:8080
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored `vendor/makefun-game.ts` library.

## Layout

- `game/index.html` — the page; everything else is drawn on one canvas
- `game/src/config.js` — every tuning number in one place
- `game/src/random.js` — the seeded generator (one seed, one race)
- `game/src/track.js` — the circuit: spline, centreline, kerbs, checkpoints
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — every sound synthesized with Web Audio; no audio files
- `game/src/cars.js` — car physics, drifting, and the AI drivers
- `game/src/world.js` — the race: laps, clock, positions, results
- `game/src/render.js` — the painted coast, the cars, the HUD and the screens
- `game/src/shots.js` — the four screenshot scenes, staged from real race state
- `game/src/main.js` — the loop, the input, the screens
- `screenshots/` — four real renders of the game's own code
- `test-headless.mjs` — the headless play-test: plays the game, takes the
  screenshots, checks the laps, and checks the dossier reproduces byte for byte

## Headless test

```sh
node serve.ts --port 8094   # in one shell
node test-headless.mjs      # 27 checks: live play, screenshots, laps, dossier
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=csqsp2k5&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
