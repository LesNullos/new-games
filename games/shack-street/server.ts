// Server only: it knows the whole day's prices before they happen.
import type { MarketState, Trade } from './game'
import { BETS, DAY_MS, isOver, NEWS_UP, OPEN_MS, RUSH_TICKS, START_PRICE, TARGETS, TICK_MS, TICKS, worthOf, type Side } from './rules'

type Random = () => number

export type SavedTrade = Omit<Trade, 'mine'> & { playerId: string }
export interface Day {
  day: number
  /** Secret: `view` only shows the past. */
  prices: number[]
  trades: SavedTrade[]
}

export const dayOf = (now: number) => Math.floor(now / DAY_MS)

/**
 * The price moves at random. On average it goes nowhere, so there's no pattern to beat, up or down: every up is balanced
 * by its down.
 */
export function drawPrices(random: Random): number[] {
  const prices = [START_PRICE]
  for (let tick = 1; tick <= TICKS; tick++) {
    const rush = tick > TICKS - RUSH_TICKS
    const news = random() < (rush ? 0.09 : 0.045)
    const up = news ? NEWS_UP : (rush ? 0.05 : 0.025) * (0.3 + 1.4 * random())
    const down = up / (1 + up)
    prices.push(prices[tick - 1]! * (random() < down / (up + down) ? 1 + up : 1 - down))
  }
  return prices
}

const tickAt = (day: Day, now: number) => Math.max(0, Math.min(TICKS, Math.floor((now - day.day * DAY_MS) / TICK_MS)))
const isOpen = (day: Day, now: number) => dayOf(now) === day.day && now < day.day * DAY_MS + OPEN_MS

function finish(day: Day, trade: SavedTrade, tick: number) {
  trade.closedAt = tick
  trade.closedPrice = day.prices[tick]!
  trade.won = worthOf(trade.side, trade.amount, trade.price, trade.closedPrice)
}

/** Closes lost trades, those that reached their target, and everything at the bell. Returns the trades it closed, which must be paid. */
export function settle(day: Day, now: number): SavedTrade[] {
  const until = tickAt(day, now)
  return day.trades.filter((trade) => {
    if (trade.closedAt !== undefined) return false
    for (let tick = trade.openedAt + 1; tick <= until; tick++) {
      const price = day.prices[tick]!
      const lost = isOver(trade.side, trade.amount, trade.price, price)
      const goal = trade.target && worthOf(trade.side, trade.amount, trade.price, price) >= trade.amount * (1 + trade.target / 100)
      if (!lost && !goal) continue
      finish(day, trade, tick)
      if (lost) trade.forced = true
      return true
    }
    if (until < TICKS) return false
    finish(day, trade, TICKS)
    return true
  })
}

/** Call `settle` first. */
export function open(day: Day, playerId: string, name: string, side: Side, amount: number, now: number, target?: number | null) {
  if (!BETS.includes(amount)) throw new Error('Pick one of the amounts.')
  if (side !== 'up' && side !== 'down') throw new Error('Pick up or down.')
  // No target arrives as null when it's sent as JSON
  if (target != null && !TARGETS.includes(target)) throw new Error('Pick one of the targets.')
  if (!isOpen(day, now)) throw new Error('The market is closed.')
  if (day.trades.some((t) => t.playerId === playerId && t.closedAt === undefined)) throw new Error('Close your trade first.')
  const tick = tickAt(day, now)
  const id = day.day * 10_000 + day.trades.length
  day.trades.push({ id, playerId, name, side, amount, target: target ?? undefined, price: day.prices[tick]!, openedAt: tick })
}

/** Call `settle` first. Returns the trade, with what to pay in `won`. */
export function close(day: Day, playerId: string, id: number, now: number): SavedTrade {
  const trade = day.trades.find((t) => t.id === id && t.playerId === playerId && t.closedAt === undefined)
  if (!trade || !isOpen(day, now)) throw new Error('This trade is already closed.')
  finish(day, trade, tickAt(day, now))
  return trade
}

/** What a player may see: never the prices to come. */
export function view(day: Day, before: Day | undefined, playerId: string, now: number): MarketState {
  const show = ({ playerId: id, ...trade }: SavedTrade): Trade => ({
    ...trade,
    target: id === playerId ? trade.target : undefined,
    mine: id === playerId,
  })
  const openAt = day.day * DAY_MS
  return {
    serverNow: now,
    day: day.day,
    openAt,
    closeAt: openAt + OPEN_MS,
    nextAt: openAt + DAY_MS,
    prices: day.prices.slice(0, tickAt(day, now) + 1),
    trades: day.trades.map(show),
    yesterday: before?.trades.map(show).filter((t) => t.mine) ?? [],
  }
}
