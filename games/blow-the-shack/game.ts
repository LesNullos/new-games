import type { Act, Bought, SymbolId, Win } from './rules'

export const game = { id: 'blow-the-shack', title: 'Blow the Shack', route: '/blow-the-shack' }

export interface Spin {
  /** 5 reels of 3 symbols, top to bottom, with the builder pig's hats already on. */
  reels: SymbolId[][]
  /** Hats the builder pig throws in after the reels stop, and what was there before. */
  thrown: { spot: number; under: SymbolId }[]
  wins: Win[]
  /** The bonus, if there is one. */
  acts: Act[]
  /** Everything together, in coins. */
  won: number
}

/** What the page needs from the server. Throw an Error with a readable message to refuse. */
export interface ShackApi {
  /**
   * `buy` goes straight to a bonus, for a higher price: `costOf(bet, buy)`.
   * `id` is made up by the page. If the same one comes twice, return the same spin and don't charge again.
   */
  spin(id: string, bet: number, buy?: Bought): Promise<Spin>
}
