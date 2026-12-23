# Shared pieces

Copy this folder next to the games. `sound.ts`, `fx.ts`, `ConfettiLayer.vue`, `BetPicker.vue`, `GameError.vue` and `GameHeader.vue` need nothing else.

From 1024 pixels wide, the games move their controls and the club to a panel on the right, and the keyboard works:
`GameHeader.vue` presses the button marked with that key, such as `data-key="Space"`.

## The club: coins, jackpot, big wins and weekly ranks

Optional, and connected once for every game. Without it, the games simply don't show it.

1. In the site's app: `app.provide(CLUB, createClub({ state, react }))`, from `club.ts`.
2. Save one `Club` (see `clubServer.ts`), or keep each account with the player's own data. `coins` should be the player's real
   Goon Coins. Write two signed-in calls that both return `view(club, playerId, now)`:
   - `state()`
   - `react(winId, reaction)`: `react(...)`
3. In every game's own call, **in the same transaction**:
   - Start with `roll(club, now)`, which starts new weeks.
   - To take a bet: `check` first, then the game's own function, then `take`. Both throw if the player can't pay.
   - To give winnings: `pay`.
   - `announce` a big win. The playground uses 5x in Crash, 6x in Plinko, 10x in the slot, 40x for its bought bonuses and
     +50% in Shack Street.
   - `recordBet` once for every finished bet, **lost ones too**, with the game's title. It keeps the personal bests and win
     streaks. For bought bonuses, the bet is the full price. Split the G has no bets: use `recordScore`.
   - After each slot spin or Plinko drop: `feedPot(club, cost)`.

`playground/fakeServer.ts` does all of this for every game: copy from there.

The 👑 and 🤡 of last week are in `view(...).lastWeek`, for a frame on the profile pictures.

## The jackpot

Split the G shares it out. Every slot spin and Plinko drop adds 1% of the bet. After midnight, the closest pour gets 50%, the
second 30% and the third 20% (`SHARES` in `club.ts`). If fewer than three people win, the rest stays in. If nobody does, all
of it stays. After each payout, the house adds 500 for the next day.

At the start of the club's `state()` and of every Split the G call, in the same transaction:

```ts
for (const day of [today, yesterday]) {
  const players = closeDay(day, now) // from split-the-g/server.ts, gives them only once
  if (players) sharePot(club, day.key, players, now)
}
```

Save the day too: that's what stops it from paying twice. Never drop a day that isn't closed yet.
