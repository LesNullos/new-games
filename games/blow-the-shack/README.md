# Blow the Shack

A slot machine about the big bad wolf. 5 reels, 243 ways to win. Hard hats start free spins that build straw, wood and brick
houses, then the wolf blows them down for the prizes inside. Three wolves climb a mansion, up to the grand prize. Has turbo,
auto spin and buying a bonus. Prototype: no real coins yet.

The rules follow the structure of a real casino game. The name, art and prizes are our own: keep it that way, since that
game's name and look belong to its maker.

## Adding it to nullos.ca

1. Copy this folder and `shared/` in, next to each other, and add a `/blow-the-shack` route with
   `meta: { fullscreen: true }`, like BK Bird.
2. Show `<BlowTheShackPage :api="{ spin }" @feel="yourHaptics" />`. Put the site's header with its back button in the
   `header` slot: the home-screen app has no browser back button. Leave its right side free for the sound button.
3. Write one signed-in server call, `spin(id, bet, buy)`. In a transaction: if this player already used this `id`, return the
   saved spin. Otherwise take `costOf(bet, buy)` coins, run `spin(bet, random, buy)` from `server.ts` with a secure random
   source (numbers from 0 up to, but not including, 1), pay `won`, save it under the `id`, and return it.

The coins are settled before the reels stop, bonus included, so closing the app mid-spin loses nothing.

## Odds

About 96% of the bets comes back: half from the reels, the rest from a bonus about once every 41 spins. Bought bonuses give
back 94 to 96%.

**The grand prize is 5000 times the bet, so 500,000 coins on a bet of 100.** It's about 1 in 5 million spins, but lower
`JACKPOTS` and the top `FLOORS` in `rules.ts` if that would break the coin economy. After changing any number, run the tests:
`odds.ts` works out the return.
