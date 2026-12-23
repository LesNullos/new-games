# Bongaroo Derby

**On hold.** To bring it back, move this folder to `games/`, change `../../games/shared/` back to `../shared/` in its
imports, and restore its lines in `playground/` from commit `b7bafd7`.

One race a night at 9 pm. Everyone bets on a Nullo and every phone shows the same race. Prototype: no real coins yet.

## Adding it to nullos.ca

1. Copy this folder and `shared/` in, next to each other, and add a `/bongaroo-derby` route with `meta: { fullscreen: true }`, like BK Bird.
2. Show `<BongarooDerbyPage :api="{ state, bet }" @feel="yourHaptics" />`. Put the site's header with its back button
   in the `header` slot: the home-screen app has no browser back button. Leave its right side
   free for the sound button.
3. Save one record per night: `lockAt` (from `nextLockAt` in `server.ts`), `raceAt` (`lockAt + LOCK_MS`), the runners with
   their strengths frozen for that night, and the bets.
4. Write two signed-in server calls:
   - `bet(runnerId, amount)`: refuse after `lockAt`, a second bet, an unknown runner, or an amount not in `BETS`. Take
     the coins, then return the state.
   - `state()`: return `DerbyState`, with `serverNow: Date.now()`. Keep returning tonight's race for a minute or two after
     `raceAt + RACE_MS` so people can see the result, then return tomorrow's.
5. The first `state()` call after `lockAt` draws the race: save a random seed and `drawOrder(runners, random)` using a
   secure random source, and pay the winners `payout(amount, oddsOf(runners, id))`. Do it **once, in a transaction**.
   If nobody opens the page that night, settle it on the next visit, so no scheduled job is needed.

**Never send the seed or order before bets lock**, and never import `server.ts` from a page.

Runners become kangaroos with their own face: give each one a square `picture` and a `color`. The last second plays in
slow motion for everyone at once, then the top three get a podium.

## Odds

A runner's chance is their `strength` divided by everyone's total. Work it out from their shack stats, for example
points per event. Squaring it makes favourites and underdogs stand out more. It must be above 0.
