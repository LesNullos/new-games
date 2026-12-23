# Shack Street

One stock that everyone trades at the same time. Buy if you think it goes up, short if you think it goes down. A new trading
day opens every minute, 24/7: 50 seconds that end with a wild rush hour, then the bell closes every trade and shows who made
the most. Prototype: no real coins yet.

## Adding it to nullos.ca

1. Copy this folder and `shared/` in, next to each other, and add a `/shack-street` route with `meta: { fullscreen: true }`,
   like BK Bird.
2. Show `<ShackStreetPage :api="{ state, open, close }" @feel="yourHaptics" />`. Put the site's header with its back button in
   the `header` slot: the home-screen app has no browser back button. Leave its right side free for the sound button.
3. Save the current `Day` and the one before where only the server can read them: `prices` holds the future. Write three
   signed-in calls with `server.ts`. Each is a transaction that uses the server's own clock and starts like this:
   - If `dayOf(now)` isn't the saved day, `settle` the saved one, pay the `won` of every trade it returns, keep it as the day
     before, and save a new one with `drawPrices(random)`. Use a secure random source.
   - `settle` the current day too, and pay what it returns.

   Then `open(side, amount, target)` takes the coins and calls `open`, and `close(id)` calls `close` and pays the trade's `won`. All
   three calls return `view(day, before, playerId, now)`.
4. If nobody is on the page, a day only settles when someone next opens it. To pay people sooner, also run step 3's start
   every minute on a schedule.

An open page asks for `state` about 3 times a second while the market is open, and once a second during the break. If that's
too much for the hosting, raise the 350 in `poll`.

## Fairness

The price is random and goes nowhere on average, so neither buying nor shorting beats it. The house keeps 3% when a trade
closes (`FEE` in `rules.ts`), plus rounding down to whole coins. Shorts close by themselves when the price is up 50%, so nobody
can lose more than they put in.
