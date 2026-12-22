import type { Verdict } from './sim'

export const game = {
  id: 'split-the-g',
  title: 'Split the G',
  route: '/split-the-g',
  /** Leaderboard: highest wins, shown with two decimals. */
  scoreUnit: '%',
}

/** What the page needs from the server. On the site, back these with two functions. */
export interface SplitTheGApi {
  /** Uses today's try and gives back its seed. Throw an Error with a readable message to refuse. */
  start(): Promise<{ id: string; seed: number }>
  /** Judges the pour. `canRetry` shows the "Pour again" button. */
  finish(id: string, stopMs: number): Promise<Verdict & { canRetry: boolean }>
}
