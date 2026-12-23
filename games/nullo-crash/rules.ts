// Shared by the page and the server.

export const BETS = [10, 20, 50, 100]
/** Heights where a bet can cash out by itself. */
export const AUTOS = [1.5, 2, 3, 5, 10]
/** What friends can throw at the flight, and how long to wait between two. */
export const CHEERS = ['🔥', '😱', '🐔']
export const CHEER_MS = 400
/** The top: everyone still in is cashed out here and the round ends. */
export const MAX = 50
/** Time to bet before each flight. */
export const BET_MS = 5000
/** Time to see the result before the next round. */
export const SHOW_MS = 2500
const GROWTH = 0.00015

/** The exact, smooth height. Only for drawing: coins use `multiplierAt`. */
export const climbAt = (ms: number) => GROWTH * Math.max(0, ms)

/** 1.00 at takeoff, 2x after about 5 seconds, 10x after about 15. */
export function multiplierAt(ms: number): number {
  return Math.min(MAX, Math.floor(Math.exp(climbAt(ms)) * 100 + 1e-9) / 100)
}

export const timeTo = (multiplier: number) => Math.log(multiplier) / GROWTH
