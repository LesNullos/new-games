export const game = { id: 'nullo-crash', title: 'Nullo Crash', route: '/nullo-crash' }

export interface CrashPlayer {
  name: string
  bet: number
  mine: boolean
  /** Set once they're out safely. */
  cashedAt?: number
  won?: number
}

/** One round, the same for everyone on the site. */
export interface CrashState {
  /** The server's clock, so every phone shows the same height at the same moment. */
  serverNow: number
  round: number
  /** Bets close and Peep takes off. */
  startAt: number
  players: CrashPlayer[]
  /** Only once he has fallen. Never send it earlier. */
  crashedAt?: number
  /** When the next round opens. Only once he has fallen. */
  nextAt?: number
  /** Where he fell in the last rounds, newest first. */
  history: number[]
}

/** What the page needs from the server. Throw an Error with a readable message to refuse. */
export interface CrashApi {
  state(): Promise<CrashState>
  bet(round: number, amount: number): Promise<CrashState>
  cashOut(round: number): Promise<CrashState>
}
