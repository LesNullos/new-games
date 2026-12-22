import type { Verdict } from './sim'

export const game = { id: 'split-the-g', title: 'Split the G', route: '/split-the-g' }

export interface Entry extends Verdict {
  name: string
  mine: boolean
}

/** Today's results. */
export interface DayView {
  /** Such as 2026-12-22. */
  day: string
  serverNow: number
  /** Midnight, when everyone gets a new pour. */
  resetsAt: number
  /** How many people have poured today. */
  poured: number
  /** Best first. Empty until you've poured: where everyone landed is a surprise. */
  board: Entry[]
  /** Yesterday's winner. */
  champion?: { name: string; score: number }
}

/** What the page needs from the server. Throw an Error with a readable message to refuse. */
export interface SplitTheGApi {
  state(): Promise<DayView>
  /** Uses today's pour. If it was started but never finished, gives the same one back. */
  start(): Promise<{ id: string; seed: number }>
  /** Scores the pour. Sending the same one again changes nothing. */
  finish(id: string, stopMs: number): Promise<DayView>
}
