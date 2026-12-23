export const game = { id: 'bongaroo-derby', title: 'Bongaroo Derby', route: '/bongaroo-derby' }

export interface Runner {
  id: string
  name: string
  /** Bigger is better. The chance of winning is this number's share of everyone's total. */
  strength: number
  color: string
  picture?: string
}

export interface Bet {
  player: string
  runnerId: string
  amount: number
  mine: boolean
}

export interface DerbyState {
  /** The server's clock, so every phone shows the same race at the same moment. */
  serverNow: number
  lockAt: number
  raceAt: number
  runners: Runner[]
  bets: Bet[]
  /** Only once bets are locked. `order` lists runner ids, winner first. */
  race?: { seed: number; order: string[] }
}

/** What the page needs from the server. Throw an Error with a readable message to refuse. */
export interface DerbyApi {
  state(): Promise<DerbyState>
  bet(runnerId: string, amount: number): Promise<DerbyState>
}
