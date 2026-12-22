# Split the G

Stop the pour with the beer line in the middle of the G. This is a prototype: there are no coins, pot or
daily limit yet.

## Adding it to nullos.ca

1. Copy this folder into the site. It only needs Vue and Tailwind. It uses the site's existing `bg-yellowy`,
   `bg-bluey`, `font-tusker-7600` and `shadow-cartoon` styles.
2. Add a `/split-the-g` route that shows `SplitTheGPage.vue` and passes it an `api` (see `SplitTheGApi` in
   `game.ts`):

   ```vue
   <SplitTheGPage :api="{ start, finish }" />
   ```

3. Write the two server calls:
   - `start()`: check the player is signed in and hasn't poured today, save a random whole-number seed
     (0 to 2^32 - 1) with a run ID, then return `{ id, seed }`. If they left before pouring, return the same run.
   - `finish(id, stopMs)`: check the run belongs to the player and isn't finished, call
     `judge(seed, stopMs)` from `sim.ts` with the **saved** seed, save the score, then return
     `{ ...verdict, canRetry: false }`. If the run is already finished, return the saved result, so that
     resending after a lost connection works.
4. Add it to the games list, navigation and leaderboard. Highest score wins.

## Still to decide

- Where the pot comes from, who gets it in a tie, and what happens if only one person plays.
- Cheating: the browser knows the seed, so a determined player could work out the perfect stop time. The server
  should at least reject a `stopMs` longer than the time since `start()`.

## Files

| File | What it does |
|---|---|
| `sim.ts` | The rules. No browser code, so the server can use it |
| `scene.ts` | The drawing |
| `SplitTheGPage.vue` | The screen and controls |
| `game.ts` | Name, route, and what the page needs from the server |
| `sim.test.ts` | Tests for the rules (uses Vitest, safe to leave out) |
