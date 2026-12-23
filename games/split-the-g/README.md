# Split the G

Stop the pour so the beer line ends in the middle of the G. Beer still falling when you stop lands too. One pour a day,
then you see where everyone else landed. `view` keeps the results hidden from anyone who hasn't poured yet. Prototype: no coins or pot yet.

## Adding it to nullos.ca

1. Copy this folder and `shared/` into the site, next to each other. They only need Vue and Tailwind, and use the site's
   own colours, title font and shadows.
2. Add a `/split-the-g` route with `meta: { fullscreen: true }`, like BK Bird. Show
   `<SplitTheGPage :api="{ state, start, finish }" @feel="yourHaptics" />`. Put the site's header with its back button in
   the `header` slot: the home-screen app has no browser back button. Leave its right side
   free for the sound button.
3. Save one `Day` per date (`dayOf(Date.now())`, Toronto time) and write three signed-in server calls with `server.ts`:
   - `state()`: `view(today, yesterday, playerId, now)`.
   - `start()`: `start(today, playerId, name, newId, seed, now)` with a random whole-number seed (0 to 2^32 - 1).
   - `finish(id, stopMs)`: `finish([today, yesterday], playerId, id, stopMs, now)`, then return `view(...)`.
   - Load and save the day in a transaction, so two people finishing together don't erase each other.
4. Add it to the games list and navigation.

## Still to decide

- Where the pot comes from, who gets it in a tie, and what happens if only one person plays.
- Cheating: the browser knows the seed, so a determined player could work out the perfect stop time.
