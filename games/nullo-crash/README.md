# Nullo Crash

Everyone on the site shares the same flight. Bet during the countdown, watch the multiplier climb with Peep, and cash out
before he falls. Everyone sees who got out and who didn't. Prototype: no real coins yet.

## Adding it to nullos.ca

1. Copy this folder and `shared/` in, next to each other, and add a `/nullo-crash` route with `meta: { fullscreen: true }`, like BK Bird.
2. Show `<NulloCrashPage :api="{ state, bet, cashOut, cheer }" :peep="pictureUrl" @feel="yourHaptics" />`. Put the site's header
   with its back button in the `header` slot: the home-screen app has no browser back button. Leave its right side
   free for the sound button.
3. Save **one round for the whole site** and write four signed-in server calls. Each one, **in a transaction**: loads the
   round, runs `round = advance(round, Date.now(), random)` from `server.ts`, does its own part, saves, moves the coins,
   and returns `view(round, playerId, Date.now())`.
   - `state()`: nothing more.
   - `bet(roundId, amount, auto)`: `placeBet(...)`, then take the coins if the bet was added.
   - `cashOut(roundId)`: `cashOut(...)`.
   - `cheer(emoji)`: the function of the same name. It returns nothing. No coins move.
   - `random` must be a secure random source that gives numbers from 0 up to, but not including, 1.
4. `finished(round, now)` lists the bets whose result is known. Handle each one once: pay its `won`, or record the loss. `cashOut` sets it, and so does `advance` for auto cash-outs and anyone still in at 50x, so
   save and pay for the round `advance` was given before replacing it with a new one.

**Always return `view(...)`, never the round itself**: the round says when he falls. Never import `server.ts` from a page.

Flights run back to back, 24/7, with no scheduled job: `advance` works out which round is on right now and plays out any
that were missed while nobody was looking.

## Good to know

- The page asks for news 4 times a second during a flight and once a second between flights, for each open phone.
  Check that this fits the site's hosting and database limits. Live updates (a WebSocket or similar) would cut that down.
- Reactions are saved on the round, so each one is a write. If that's too many, send them over a live channel instead.
- A cash-out counts when the server receives it, so a slow connection can cost a player a close call.
- Players get back about 97% of what they bet over time. Change `RETURN` to adjust it.
- Sounds are made in `shared/sound.ts` (no files). To use the site's own, replace what's in there.
