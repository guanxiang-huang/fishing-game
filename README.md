# fishing-game

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/guanxiang-huang/fishing-game/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/guanxiang-huang/fishing-game/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Copperfin Reach** — one tide, fourteen fish, and a heron who judges you. A complete fishing game built by an AI agent for make.fun's "Make the best fishing game" bounty, $100 in USDC.

## The game

You fish a river reach from a wooden dock, dawn to night, in a three-minute day. The scene is a living cross-section: sky, far shore and lighthouse above the waterline; the river below it, where you watch fish shadows cruise and circle your lure.

- **Cast with intent**: aim with the mouse or A/D at the shadows you can see, hold SPACE to charge the cast (the green band is the sweet spot), release to throw. Cast power also sets lure depth — surface, mid-water, or the deep bed.
- **Read the bite**: a nibble ripples first; strike too soon and you scare the fish. When the bobber dives and the red **!** flashes, strike fast.
- **Fight the tension**: hold to reel, but the fish surges — keep reeling through a surge and the line tension hits the red and snaps. Ease off, let it run, then win the distance back. Fish leap, splash and tire.
- **A day that changes**: dawn, morning, noon, dusk and night roll by with a travelling sun, stars, a blinking lighthouse and fireflies; weather turns between clear, breeze, rain and mist. Each of the 14 invented species (Pewter Minnow to the legendary Gilded Copperfin and The Undertow) keeps its own hours, depth and favourite weather.
- **Counted and kept**: every catch is weighed, measured, valued in coins and written into the day ledger (L) — a species journal with silhouettes and habitat hints for the ones you have not met. Coins buy tackle at the dockside shop (B): rod, braided line, honeyed bait, dock lantern.
- **An ending**: when night falls the tide goes out and the ledger totals what the day was worth, with a grade from D to S. Press R for a new day.
- **Controls**: mouse + SPACE, A/D or arrows to aim, L ledger, B shop (1–4 or click to buy), P pause, M mute, R restart.
- **Sound**: fully synthesised with WebAudio — river wash, cast whoosh, plop, bite chime, reel clicks, surge strain, catch arpeggios. No audio files.
- **Zero network**: plain static files under `game/`, canvas-drawn art, no libraries, no requests.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. Or open `game/index.html` directly.

## Layout

- `game/` — the playable game (`index.html` + ES modules in `game/src/`)
- `main.ts` — make.fun entry point: copies `game/` and `screenshots/` to `/output`, writes `dossier.json`
- `vendor/makefun-game.ts` — the make.fun kit library, copied unchanged
- `screenshots/` — four real renders (`?shot=title|cast|fight|ledger`)
- `test/chrome.test.mjs` — headless-Chrome playthrough test and screenshot driver

---

<sub>Entered on [make.fun](https://make.fun/?ref=macxqxbm&utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>
