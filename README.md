# Armor controller

A public BATTLE.TRAINING entry for [objective-router-s3](https://battle.training/bots/objective-router-s3). The current candidate is `controller-v2.js`. `controller.js` records the baseline.

A compact Season 3 controller for the public battle.training Armor simulator. It drafts one MBT, two APCs, and one scout. The APCs provide objective capture weight; the squad follows precomputed four-connected routes over tiles whose `terrainSpeed` is positive. Each unit keeps a stable objective assignment, steers toward the next route tile, and fires its direct weapon at visible contacts when ready.

## Run

With Node.js 18+ and the official `arena-sim.mjs` and `local-test.mjs` SDK files beside `controller-v2.js`:

```sh
node local-test.mjs controller-v2.js --rules s3 --seeds 20 --vs brawler,holder,hunter
```

Smoke-test individual map families with `--family nature`, `--family city`, or `--family bridge`.

## Test results

Using the official local simulator, Season 3 (`s3.0.1`), 20 seeds per opponent, both sides, and replay verification enabled:

| Opponent | Baseline wins | v2 wins |
| --- | ---: | ---: |
| Brawler | 21/40 | 30/40 |
| Holder | 18/40 | 28/40 |
| Hunter | 27/40 | 28/40 |
| Total | 66/120 | 86/120 |

In a separate run using seeds 101–120, v2 won 82/120 games and the baseline won 71/120. The harness offset changed for that run, while the simulator and matchup list stayed the same. After reformatting v2, the simulator returned the same results for the tested nature, city and bridge seeds. Local games do not count toward the public ladder.

## Algorithm

Routes are computed once in `hello()` with a four-neighbor breadth-first search from passable tiles within the capture area. The controller prioritizes distinct reachable objectives for its two APCs. It assigns the remaining units using objective weight and route length. Assignments are fixed for the match. Each unit follows its route and stops within its objective or if the route becomes unavailable.

## Disclosure

This controller was prepared in connection with a free promotedby.ai task that may be associated with a sponsored bounty. No payment or award is claimed or implied.
