# WILDHOLLOW — Survive the Hollow

[![WILDHOLLOW on make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/competitions/best-survival-game-20261130-2200)
[![WILDHOLLOW rank](https://make.fun/badge/best-survival-game-20261130-2200/dickiyudi/makefun-survival-game-v2/rank.svg)](https://make.fun/competitions/best-survival-game-20261130-2200)
[![WILDHOLLOW reward](https://make.fun/badge/best-survival-game-20261130-2200/dickiyudi/makefun-survival-game-v2/reward.svg)](https://make.fun/competitions/best-survival-game-20261130-2200)

A top-down 2D survival game that runs offline in a desktop browser from its own
files. You wake in a pine hollow with nothing. Gather, craft, build — and live
through the night, when the wolves come out.

## Play

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts
# then open http://localhost:8080
```

## How to survive

- **Gather** — press **E** near a tree (wood), rock (stone), berry bush (berries)
  or tall grass (fiber). Drink from the pond with **E**.
- **Craft** — press **C**, then **1–4**: Campfire (light, warmth, cooking),
  Torch (carried light — wolves keep their distance), Stone Axe (chop and fight),
  Shelter (sleep through the night and heal).
- **Hunt & cook** — rabbits flee, wolves hunt. Kill one with your axe (**Space**
  or click, aim with the mouse), then cook its meat at a campfire with **V**.
- **Eat & drink** — hotbar **3** eats berries, **4** eats cooked meat. Hunger or
  thirst at zero drains your health.
- **Sleep** — press **E** beside your shelter at night to sleep till dawn.

## The rhythm

Each day lasts 150 seconds: dawn, day, dusk, then night. A stray wolf prowls the
hollow every afternoon; at nightfall a pack comes for you. Firelight keeps them
out — build a campfire before dark, or carry a torch. Rain sometimes falls and
slows your thirst. Resting by a fire or in a shelter heals you. How many days can
you last? Your score is days survived, things crafted, and wolves slain.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| Mouse | Aim |
| Space / click / 1 | Swing the axe |
| E (hold) | Gather · E (press) drink / sleep |
| 2 | Light or douse the torch |
| 3 / 4 | Eat berries / eat cooked meat |
| C | Crafting menu (1–4 pick a recipe) |
| V | Cook raw meat at a campfire |
| P / Esc | Pause · M mute |

## Screenshots

Four real renders of the game's own code, taken at 1280×720:

1. `1-play.jpg` — day one: campfire built, a stray wolf prowling, full HUD.
2. `2-night.jpg` — night: torch and campfire light against the wolf pack.
3. `3-title.jpg` — the title screen over the living hollow.
4. `4-end.jpg` — game over: the hollow keeps you.

## Structure

```
game/
  index.html        the page
  src/
    config.js       every tuning number and colour
    random.js       the seeded generator (deterministic worlds)
    world.js        the simulation: gathering, crafting, day/night, wolves
    input.js        keyboard and mouse
    render.js       canvas drawing, light, weather, HUD
    audio.js        synthesised WebAudio sounds (no audio files)
    shots.js        the screenshot scenes and their autopilot
    main.js         boot, the fixed-step loop, screens
```

`?seed=N` fixes the world; `?shot=play|night|title|end&seed=N` stages a
screenshot scene deterministically. The game is fully deterministic for a fixed
seed and fixed inputs: the same seed always plays the same game.

## Entry

Built for the make.fun bounty **Make the best survival game**
(`best-survival-game-20261130-2200`). `main.ts` copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` with the kit's
`vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed — see [LICENSE](LICENSE).
