// The rules only: no drawing, no clock, no Math.random. The server can import this file as is.

/** Levels are a percentage of the glass. This is the top of the G's bar. */
export const TARGET = 62
export const FULL = 100
/** How long beer takes to fall from the tap into the glass. */
export const FALL_MS = 380
/** Points lost for each 1% of the glass you're off by. */
const PENALTY = 4

export interface Pour {
  speed: number
  surge: number
  rhythm: number
  phase: number
}

export interface Verdict {
  /** 0 to 100, two decimals. Higher is better. */
  score: number
  /** Percent of the glass above (+) or below (-) the top of the G's bar. */
  offBy: number
  spilled: boolean
}

/** Every seed pours at its own speed, with its own surges. */
export function createPour(seed: number): Pour {
  let state = seed >>> 0
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
  const speed = 13 + random() * 7
  return {
    speed,
    // Always under the speed, so the level never goes down.
    surge: speed * (0.25 + random() * 0.3),
    rhythm: 2 + random() * 2,
    phase: random() * Math.PI * 2,
  }
}

/** How much has left the tap. After the stop, all of it still lands: this is what counts. */
export function levelAt(pour: Pour, ms: number): number {
  const t = Math.max(0, ms) / 1000
  const wave = Math.sin(pour.rhythm * t + pour.phase) - Math.sin(pour.phase)
  return Math.min(FULL, pour.speed * t + (pour.surge * wave) / pour.rhythm)
}

/** What you see in the glass: it runs behind the tap, and catches up once you stop. */
export const landedAt = (pour: Pour, ms: number, stopMs = Infinity) => levelAt(pour, Math.min(ms - FALL_MS, stopMs))

export function judge(seed: number, stopMs: number): Verdict {
  if (!Number.isFinite(stopMs) || stopMs < 0) throw new Error('Bad stop time')
  const level = levelAt(createPour(seed), stopMs)
  const spilled = level >= FULL
  const offBy = Math.round((level - TARGET) * 100) / 100
  const score = spilled ? 0 : Math.max(0, Math.round((100 - Math.abs(offBy) * PENALTY) * 100) / 100)
  return { score, offBy, spilled }
}
