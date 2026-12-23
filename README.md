# Nullos new games

Game prototypes for nullos.ca. Each folder in `games/` is one game that can be copied into the site, together
with `games/shared/` (sounds, confetti, and the coins, jackpot and ranks they share). Its README explains how,
and [games/CLAUDE.md](games/CLAUDE.md) is the full guide, written for the Claude that works on the real site.
Games in `archive/` are on hold. `playground/` is only for trying the games locally. Its fake server is shared, so phones and
tabs open on the same playground play together.

```sh
npm install
npm run dev     # play it on this computer
npm run phone   # play it on an iPhone: open the "Network" link on the same Wi-Fi
npm test        # check the rules
npm run check   # check the types
```

Players mostly use the iPhone home-screen app, so check every game on a phone.

Each game's rules are separate from its screen. `server.ts` files hold the secrets (when Peep falls, the market's next prices), so
only the server may import them.
