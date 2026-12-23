export const game = { id: 'nullo-crash', title: 'Nullo Crash', route: '/nullo-crash' }

export interface CrashPlayer {
  name: string
  bet: number
  mine: boolean
  /** Cashes out by itself at this height. */
  auto?: number
  /** Set once they're out safely. */
  cashedAt?: number
  won?: number
}

/** An emoji someone threw at the flight. */
export interface Cheer {
  /** Always higher than the ones before. */
  id: number
  name: string
  emoji: string
  mine: boolean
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
  /** The ones from the last few seconds. */
  cheers: Cheer[]
}

/** What the page needs from the server. Throw an Error with a readable message to refuse. */
export interface CrashApi {
  state(): Promise<CrashState>
  /** `auto` is one of `AUTOS`, to cash out by itself there. */
  bet(round: number, amount: number, auto?: number): Promise<CrashState>
  cashOut(round: number): Promise<CrashState>
  /** `emoji` is one of `CHEERS`. Everyone sees it. */
  cheer(emoji: string): Promise<void>
}
