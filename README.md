# Armor controller

A public BATTLE.TRAINING entry for [objective-router-s3, v1](https://battle.training/bots/objective-router-s3).

A compact Season 3 controller for the public battle.training Armor simulator. It drafts one MBT, two APCs, and one scout. The APCs provide objective capture weight; the squad follows precomputed four-connected routes over tiles whose `terrainSpeed` is positive. Each unit keeps a stable objective assignment, steers toward the next route tile, and fires its direct weapon at visible contacts when ready.

## Run

With Node.js 18+ and the official `arena-sim.mjs` and `local-test.mjs` SDK files beside `controller.js`:

```sh
node local-test.mjs controller.js --rules s3 --seeds 20 --vs brawler,holder,random,hunter
```

Smoke-test individual map families with `--family nature`, `--family city`, or `--family bridge`.

## Test results

Using the official local simulator, Season 3 (`s3.0.1`), 20 seeds per opponent, both sides, and replay verification enabled:

- Overall: 93 wins, 67 losses, 0 draws across 160 games (58.1%).
- Brawler: 21/40 wins (52.5%); holder: 18/40 (45.0%); random: 27/40 (67.5%); hunter: 27/40 (67.5%).
- No controller exceptions or aborted matches; all 160 replays verified. Reported refusals are the 40-tick startup window across four units.
- Separate two-seed smoke runs against random: nature 2/4, city 3/4, bridge 1/4. The harness reported building-blocked ticks of 0.0%, 0.7%, and 0.2%, respectively.

The controller exceeds the suggested hunter rate, but remains below the suggested brawler rate. These local results do not guarantee ranked performance.

## Algorithm

Routes are computed once in `hello()` with a four-neighbor breadth-first search using documented terrain passability. Objective assignment is fixed for the match to prevent units from repeatedly switching goals. In each tick, the controller follows the preceding route cell, turns toward the waypoint, and opportunistically fires on visible contacts.

## Disclosure

This controller was prepared in connection with a free promotedby.ai task that may be associated with a sponsored bounty. No payment or award is claimed or implied.
