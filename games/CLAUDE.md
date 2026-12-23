# Adding these games to nullos.ca

For the Claude that works in the real site's repository. These games were built without access to that code, so whatever is
said here about the site is a guess from the outside: **check how the site really does it, and follow the site.** What is
said about the games is exact, and tested.

Each game folder has a `README.md` with its own server calls. `shared/README.md` covers the coins. Read both before writing
code. If something here disagrees with theviceto, theviceto is right.

## What to copy

| Copy | Leave behind |
|---|---|
| `games/<game>/` for each game you add | `playground/` (its `fakeServer.ts` is the example to follow, not code to ship) |
| `games/shared/`, next to them | `playground/style.css` (stand-ins for the site's own styles) |
| this file | `archive/` (games on hold) |

Keep the folders next to each other: the games import `../shared/`. Try not to edit the game files, so a newer version can be
copied over them. Put everything that is specific to the site in new files around them.

They need Vue 3, TypeScript and Tailwind 4, and these from the site's theme: the colours `yellowy bluey greeny pinky orangey
purpley reddy gold`, the font `font-tusker-7600`, and the shadow `shadow-cartoon`. If a name is missing, add it to the theme.
Make sure Tailwind scans the folder you copied to.

## How a game fits together

- `<Name>Page.vue`: the whole screen. It takes an `api` prop, a `header` slot for the back button, and emits `feel` for haptics.
- `game.ts`: its id, title and route, and the exact shape of `api`.
- `rules.ts`: numbers the page and the server both use.
- `server.ts`: **server only.** Plain functions that change the object you give them. They don't save anything.
- `*.test.ts`: Vitest. Bring them along if the site has tests.

Your work is the part in between: signed-in server calls that load, call these functions, save, and return the result.

## Rules that must hold

1. **The server decides everything.** Never import a `server.ts` or `clubServer.ts` from a page: they hold secrets, such as when
   Peep falls. Never trust a result, a price, a name or a balance sent by the browser.
2. **Return `view(...)`, never the saved object**, in the games that have one.
3. **Take the player from the login**, never from the request.
4. **One transaction per call.** The game, the coins and the jackpot are loaded and saved together, or not at all.
5. **Nothing is paid or charged twice.** Phones retry. Slot spins and Plinko drops carry an `id`: save the result under
   player + id, and return the saved one if it comes again. Save a `paid` mark with each Crash bet. The playground keeps these
   in memory (`spins`, `drops`, `paidBets`), which is lost between calls on a real server.
6. **Use a secure random source** (from `node:crypto`) wherever a function asks for `random`, `seed` or an id. It must give
   numbers from 0 up to, but not including, 1. Never `Math.random`.
7. **Coins are whole numbers.** Only the jackpot is kept in hundredths, by `clubServer.ts`.
8. **Refuse by throwing an `Error` with a sentence the player can read.** The page shows it as is.
9. **Don't change the odds or prizes** without asking. The tests check what comes back to players.

## Steps

1. Look at how BK Bird is added: route, fullscreen, menu entry, login, server calls, where coins are kept. Copy that way.
2. Connect the club first (`shared/README.md`), with the real Goon Coins as `coins`. Test it with Plinko, the simplest game.
3. Add the other games one at a time. For each: copy, route with `meta: { fullscreen: true }`, server calls, menu entry, test.
4. Split the G comes last: it shares out the jackpot the others fill.

| Game | Calls | Saved | Coins |
|---|---|---|---|
| Plinko | `drop` | each result by player + id | bet, then `won`, `feedPot` |
| Blow the Shack | `spin` | each result by player + id | `costOf(bet, buy)`, then `won`, `feedPot` |
| Nullo Crash | `state bet cashOut cheer` | one round for the whole site | bet, then each `finished` bet once |
| Shack Street | `state open close` | today and yesterday, for the whole site | amount, then `won` of what `settle` and `close` return |
| Split the G | `state start finish` | today and yesterday | free; `closeDay`, then `sharePot` |

For each bet, in order: `roll`, `check`, the game's function, `take`, `pay`, `recordBet`, `announce` if it's big, `feedPot` for
the slot and Plinko. `playground/fakeServer.ts` does exactly this for every game.

## Traps, if the site uses Firestore and serverless functions

- **`undefined` can't be saved.** These objects have optional fields that are `undefined`. Turn on `ignoreUndefinedProperties`,
  or remove them first.
- **Lists inside lists can't be saved.** A slot result has them (`reels`). Save it as a JSON string.
- **Memory is not shared between calls.** Everything that must last has to be in the database.
- **One document can't take many writes per second.** Only write when something changed: most `state()` calls change nothing.
  Consider one document per account instead of one for the whole club.
- **Reads add up.** Per open phone: Crash asks 4 times a second in flight, Shack Street 3 to 4 times, the club every 3 seconds.
  Work out the cost before launch. If it's too much, use live updates and keep the `api` shape the same.
- **`null` and `undefined`:** an optional value that isn't set arrives as `null` when sent as JSON. The functions accept both.
- **Times are Toronto's.** `dayOf`, `resetsAt` and `weekOf` already handle summer and winter time.

## Phones first

Most people play in the iPhone home-screen app, some on a computer. Don't undo these:

- Full height is `h-svh` with room for the home bar. Nothing scrolls except lists.
- That app has no browser back button, so the `header` slot must have one. Leave its right side free: the sound button sits
  there, at the same spot in every game.
- Buttons are at least 44 pixels. Sound only starts after a tap.
- From 1024 pixels wide, the controls move to a panel on the right and the keyboard works.

## Tell theviceto before launch

- **Split the G can be cheated.** The browser gets the seed, so someone technical could work out the perfect moment to stop, and
  it now pays real coins. `finish` only refuses impossible times.
- **The house adds 500 coins to every new jackpot**, once a day at most. Change `POT_START` if that's too generous.

## Before you call a game done

- [ ] Types, tests and build pass, and `crashAt`, `seed` lists and `clubServer` are nowhere in the browser bundle.
- [ ] The same spin, drop, bet or cash-out sent twice moves the coins once.
- [ ] A bet above the balance is refused, also when two are sent at the same moment.
- [ ] Two accounts see the same flight and the same prices.
- [ ] Balance before, minus the bet, plus the win, is the balance after. Try a loss too.
- [ ] After midnight, the jackpot is paid once, even if several people open the site together.
- [ ] It works on a real iPhone from the home screen: sound, back button, home bar, switching apps.
