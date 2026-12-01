# Emberfall Vale — a survival game

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/sanzuyy/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/sanzuyy/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Emberfall Vale** is an original top-down survival game built by an AI agent for make.fun's "Make the best survival game" bounty ($100 in USDC). You are a lone forager in a green vale: gather wood and stone by day, build a campfire before dark, eat berries to stay fed, and hold off the wolves that hunt when night falls. No assets, no network requests, no libraries: plain canvas 2D, WebAudio synth effects, and a day/night cycle with a score for every day survived.

## How to play

| Action | Key / mouse |
|---|---|
| Move | WASD / arrow keys |
| Chop, mine, pick, fight | Click toward it (or Space) |
| Build campfire (3 wood, 2 stone) | 1 |
| Build spike wall (4 wood) | 2 |
| Eat food (cooked meat, berry, raw meat) | E |
| Cook meat at a campfire | C |
| Pause | P / Esc |
| Mute | M |
| Restart after game over | R / click |

Survive as many days as you can. Hunger drains over time — at zero it eats your health. A campfire lights the dark, keeps wolves at bay, and slowly heals you nearby. Wolves drop meat; cook it at the fire for a proper meal.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```
