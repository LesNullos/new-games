# Plinko

Pick a bet and drop balls down the pegs, up to 12 at once. The edges pay 30x. Prototype: no real coins yet.

## Adding it to nullos.ca

1. Copy this folder and `shared/` in, next to each other, and add a `/plinko` route with `meta: { fullscreen: true }`,
   like BK Bird.
2. Show `<PlinkoPage :api="{ drop }" @feel="yourHaptics" />`. Put the site's header with its back button in the `header`
   slot: the home-screen app has no browser back button. Leave its right side
   free for the sound button.
3. Write one signed-in server call, `drop(id, bet)`. In a transaction: if this player already used this `id`, return the
   saved drop. Otherwise take the coins, run `drop(bet, random)` from `server.ts` with a secure random source (numbers
   from 0 up to, but not including, 1), pay `won`, save it under the `id`, and return it.

The coins are settled before the ball falls, so closing the app mid-drop loses nothing. The payouts are `SLOTS` in
`rules.ts`: on average 95.6% of the bets comes back.
