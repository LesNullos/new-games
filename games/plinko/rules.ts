// Shared by the page and the server.

export const BETS = [10, 20, 50, 100]
export const ROWS = 10
/** What each slot pays, left to right. On average 95.6% of the bets comes back. */
export const SLOTS = [30, 6, 2.5, 1.2, 0.5, 0.3, 0.5, 1.2, 2.5, 6, 30]

export const slotOf = (path: boolean[]) => path.filter(Boolean).length
export const payout = (bet: number, slot: number) => Math.floor(bet * SLOTS[slot]! + 1e-9)
