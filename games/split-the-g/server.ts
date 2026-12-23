// Server only.
import type { DayView } from './game'
import { judge, type Verdict } from './sim'

const ZONE = 'America/Toronto'

export interface Day {
  key: string
  /** Its jackpot was shared out, so no pour can change it anymore. */
  closed?: boolean
  pours: { id: string; playerId: string; name: string; seed: number; startedAt: number; verdict?: Verdict }[]
}

/** The date in Toronto, such as 2026-12-22. */
export const dayOf = (now: number) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, dateStyle: 'short' }).format(now)

/** The next midnight in Toronto, summer or winter time. */
export function resetsAt(now: number): number {
  const [y, m, d] = dayOf(now).split('-').map(Number) as [number, number, number]
  const midnight = Date.UTC(y, m - 1, d + 1)
  const hourIn = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, hour: 'numeric', hourCycle: 'h23' })
  // Toronto is 4 hours behind UTC in summer, 5 in winter.
  const summer = midnight + 4 * 3_600_000
  return Number(hourIn.format(summer)) === 0 ? summer : midnight + 5 * 3_600_000
}

/** One pour a day each. `id` and `seed` are only used if they haven't started yet. */
export function start(day: Day, playerId: string, name: string, id: string, seed: number, now: number) {
  let pour = day.pours.find((p) => p.playerId === playerId)
  if (pour?.verdict) throw new Error('You already poured today. Come back tomorrow!')
  if (!pour) {
    pour = { id, playerId, name, seed, startedAt: now }
    day.pours.push(pour)
  }
  return { id: pour.id, seed: pour.seed }
}

/** Pass today and yesterday, so a pour that runs past midnight still counts for its own day. */
export function finish(days: Day[], playerId: string, id: string, stopMs: number, now: number) {
  const pour = days.flatMap((d) => (d.closed ? [] : d.pours)).find((p) => p.id === id && p.playerId === playerId)
  if (!pour) throw new Error('That pour is gone. Start a new one.')
  if (pour.verdict) return
  if (stopMs > now - pour.startedAt) throw new Error('That pour took longer than possible.')
  pour.verdict = judge(pour.seed, stopMs)
}

function ranking(day: Day | undefined) {
  const done = (day?.pours ?? []).flatMap((p) => (p.verdict ? [{ ...p, verdict: p.verdict }] : []))
  return done.sort((a, b) => b.verdict.score - a.verdict.score || Math.abs(a.verdict.offBy) - Math.abs(b.verdict.offBy))
}

/** Pours still running at midnight get this long to finish. */
export const LATE_MS = 120_000

/**
 * Closes a day that is over. Gives the ids of who poured, closest first, only the first time. Pass them to `sharePot`.
 * A spilled or hopeless pour (0%) wins nothing.
 */
export function closeDay(day: Day, now: number): string[] | undefined {
  if (day.closed || dayOf(now - LATE_MS) <= day.key) return
  day.closed = true
  return ranking(day).flatMap((p) => (p.verdict.score > 0 ? [p.playerId] : []))
}

export function view(today: Day, yesterday: Day | undefined, playerId: string, now: number): DayView {
  const best = ranking(yesterday)[0]
  const done = ranking(today)
  const played = done.some((p) => p.playerId === playerId)
  return {
    day: today.key,
    serverNow: now,
    resetsAt: resetsAt(now),
    poured: done.length,
    board: played ? done.map((p) => ({ ...p.verdict, name: p.name, mine: p.playerId === playerId })) : [],
    champion: best && { name: best.name, score: best.verdict.score },
  }
}
