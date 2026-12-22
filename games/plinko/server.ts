// Server only: the page plays back what this decides.
import type { Drop } from './game'
import { BETS, payout, ROWS, slotOf } from './rules'

/** `random` gives numbers from 0 up to, but not including, 1. */
export function drop(bet: number, random: () => number): Drop {
  if (!BETS.includes(bet)) throw new Error('Pick one of the bets.')
  const path = Array.from({ length: ROWS }, () => random() < 0.5)
  return { path, won: payout(bet, slotOf(path)) }
}
