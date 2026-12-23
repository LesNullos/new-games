import type { Side } from './rules'

export const game = { id: 'shack-street', title: 'Shack Street', route: '/shack-street' }

export interface Trade {
  id: number
  name: string
  mine: boolean
  /** Betting that the price goes up or down. */
  side: Side
  amount: number
  /** The price when it opened. */
  price: number
  /** Positions in `prices`. */
  openedAt: number
  /** Only once it's closed. `won` is what they got back, in coins. */
  closedAt?: number
  closedPrice?: number
  won?: number
  /** Closes by itself at this return, in percent. */
  target?: number
  /** Closed early by the market itself: see `isOver`. */
  forced?: boolean
}

export interface MarketState {
  /** The server's clock, in milliseconds, like every other time here. */
  serverNow: number
  /** A new trading day starts every minute. Everyone is in the same one. */
  day: number
  openAt: number
  closeAt: number
  nextAt: number
  /** The price so far: one every `TICK_MS`, starting at 100. Never the future. */
  prices: number[]
  /** Everyone's trades today, oldest first. */
  trades: Trade[]
  /** Your trades from the day before, in case the bell closed one while you were away. */
  yesterday: Trade[]
}

/** What the page needs from the server. Throw an Error with a readable message to refuse. */
export interface MarketApi {
  state(): Promise<MarketState>
  /** One trade at a time, while the market is open. */
  /** `target` is one of `TARGETS`, to close by itself at that return. */
  open(side: Side, amount: number, target?: number): Promise<MarketState>
  close(id: number): Promise<MarketState>
}
