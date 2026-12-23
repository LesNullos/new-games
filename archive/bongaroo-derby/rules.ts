// Shared by the page and the server.
import type { Runner } from './game'

export const BETS = [5, 10, 25, 50]
/** Time between the last bet and the start, so every phone has the race in time. */
export const LOCK_MS = 10_000
/** Everyone has finished by then. */
export const RACE_MS = 30_000
const RETURN = 0.95

/** What one coin on this runner pays, bet included. */
export function oddsOf(runners: Runner[], id: string): number {
  const total = runners.reduce((sum, r) => sum + r.strength, 0)
  const runner = runners.find((r) => r.id === id)
  if (!runner) throw new Error('Unknown runner')
  return Math.max(1.1, Math.floor(((RETURN * total) / runner.strength) * 10) / 10)
}

export const payout = (amount: number, odds: number) => Math.floor(amount * odds + 1e-9)

function randomFrom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

export interface Lane {
  id: string
  finishMs: number
  /** Surges and slumps. They cancel out by the finish line. */
  waves: number[]
}

/** The winner always crosses the line here. */
const WIN_MS = 22_000
const SLOW_FROM = 21_100
const SLOW_LENGTH = 1000
const SLOW_SPEED = 0.4

/** Turns real time since the start into race time: the photo finish plays in slow motion, the same on every phone. */
export function raceTime(ms: number): number {
  if (ms < SLOW_FROM) return ms
  return Math.min(SLOW_FROM + (ms - SLOW_FROM) * SLOW_SPEED, SLOW_FROM + SLOW_LENGTH) + Math.max(0, ms - SLOW_FROM - SLOW_LENGTH / SLOW_SPEED)
}
export const isSlow = (ms: number) => ms >= SLOW_FROM && ms < SLOW_FROM + SLOW_LENGTH / SLOW_SPEED

/** The result is already decided. This only makes up an exciting way to get there. */
export function createRace(seed: number, order: string[]): Lane[] {
  const random = randomFrom(seed)
  let finishMs = WIN_MS
  return order.map((id) => {
    const lane = {
      id,
      finishMs,
      // Small enough that nobody ever runs backwards.
      waves: [0.03, 0.026, 0.02, 0.012].map((size) => (random() * 2 - 1) * size),
    }
    finishMs += 100 + random() * 440
    return lane
  })
}

/** From 0 at the start to 1 at the finish line. */
export function progressAt(lane: Lane, ms: number): number {
  const t = Math.min(1, Math.max(0, ms / lane.finishMs))
  if (t === 1) return 1
  return lane.waves.reduce((sum, size, i) => sum + size * Math.sin((i + 1) * Math.PI * t), t)
}
