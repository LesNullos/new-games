// Shared by the page and the server.

export type Side = 'up' | 'down'

export const BETS = [20, 50, 100, 200]
export const TICK_MS = 500
/** 50 seconds of trading, then a 10 second break: a new day every minute, on the minute. */
export const TICKS = 100
export const OPEN_MS = TICKS * TICK_MS
export const DAY_MS = 60_000
/** Rush hour: the last 15 seconds before the bell are twice as wild. */
export const RUSH_TICKS = 30
export const START_PRICE = 100
/** What the house keeps when a trade closes. */
export const FEE = 0.03

/** The biggest jump up in one tick. */
export const NEWS_UP = 0.3
/**
 * Shorts close by themselves once the price is up this much. One more jump can't take them past zero
 * (1.5 x 1.3 is under 2), so nobody ever loses more than they put in, and the house never covers a loss.
 */
export const SHORT_LIMIT = 1.5

/** Returns where a trade can close by itself, in percent. */
export const TARGETS = [10, 25, 50]

/** What a trade is worth, compared to what was put in. A short gains what the price loses. */
export const valueOf = (side: Side, opened: number, price: number) => (side === 'up' ? price / opened : 2 - price / opened)

/** Coins back for closing. */
export const worthOf = (side: Side, amount: number, opened: number, price: number) =>
  Math.max(0, Math.floor(amount * valueOf(side, opened, price) * (1 - FEE) + 1e-9))

/** Trades the market closes by itself: shorts at their limit, and buys that aren't worth a coin anymore. */
export const isOver = (side: Side, amount: number, opened: number, price: number) =>
  side === 'down' ? price / opened >= SHORT_LIMIT : worthOf(side, amount, opened, price) === 0

/** The stock of the day. */
export const STOCKS = [
  { ticker: 'PEEP', name: 'Peep Airlines' },
  { ticker: 'PINT', name: 'Split G Breweries' },
  { ticker: 'ROO', name: 'Bongaroo Racing' },
  { ticker: 'WOLF', name: 'Huff & Sons Demolition' },
  { ticker: 'SHAK', name: 'Shack Real Estate' },
  { ticker: 'GOON', name: 'Goon Coin Bank' },
]
export const stockOf = (day: number) => STOCKS[day % STOCKS.length]!
