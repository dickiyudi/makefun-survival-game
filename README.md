# WILDHOLLOW — Survive the Hollow

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/dickiyudi/makefun-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/dickiyudi/makefun-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A top-down 2D survival game that runs offline in a desktop browser. You wake up
alone in a pine hollow with nothing in your hands. Gather resources, craft tools,
build shelter — and live through the night, when the wolves come out.

## Play

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts
# then open http://localhost:8080
```

## How to survive

- **Gather** — walk up to a tree (wood), a rock (stone), a berry bush (berries)
  or tall grass (fiber) and interact. Drink from the pond when you are thirsty.
- **Craft** — open the crafting menu and build a Campfire (light, warmth, and a
  place to cook), a Torch (carried light — wolves keep their distance), a Stone
  Axe (chop and fight), and a Shelter (sleep through the night and heal).
- **Hunt & cook** — hunt animals with your axe, then cook the meat at a
  campfire so it restores more hunger.
- **Eat & drink** — keep your hunger and thirst above zero. If either reaches
  zero, your health starts to drain.
- **Sleep** — rest in your shelter at night to pass the dark hours and recover.

## The rhythm

Days turn into nights. During the day you gather and build; at nightfall the
wolves come for you. Firelight keeps them away — build a campfire before dark,
or carry a torch. Your score is the number of days you survive. How many days
can you last?

The game has a title screen, a game-over screen, and restart — every run is a
fresh hollow to survive.

## Tips

- Build your first campfire before the first night falls — darkness without
  fire is when the wolves are at their boldest.
- A torch in hand keeps wolves at a distance while you keep gathering.
- Cook meat instead of eating it raw: cooked food restores far more hunger.
- Drink from the pond before you get thirsty, and keep berries in your hotbar
  for emergencies.

## HUD

- **Health** — your life. Reaching zero ends the run.
- **Hunger** — falls over time; eat berries or cooked meat.
- **Thirst** — falls over time; drink from the pond.
- **Days survived** — your score, shown on the HUD and the game-over screen.

## Sound

All sound is synthesised live with WebAudio — no audio files. Gathering, crafting,
wolves, fire, and the night all have their own sounds.

## Controls

| Key | Action |
| --- | --- |
| WASD | Move |
| Mouse | Aim |
| Space | Swing the axe |
| E | Gather / drink / sleep |
| 1–4 | Hotbar: use items |
| C | Crafting menu |
| V | Cook meat at a campfire |
| P | Pause |

## Structure

```
game/
  index.html        the game page
  src/              game code (world, rendering, input, audio, screenshots)
main.ts             copies the game to the output folder for the bounty runner
serve.ts            local dev server
vendor/
  makefun-game.ts   the make.fun game kit
screenshots/        four renders of the game at 1280x720
tools/              screenshot tooling and prompts
```

## Entry

Built for the make.fun bounty **Make the best survival game**
(`best-survival-game-20261130-2200`).

MIT licensed — see [LICENSE](LICENSE).
