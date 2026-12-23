// Shared by the page and the server.

export const BETS = [10, 20, 50, 100]
export const REELS = 5

export type SymbolId = 'wild' | 'wolf' | 'hat' | 'brickPig' | 'woodPig' | 'strawPig' | 'pint' | 'brick' | 'log' | 'hay'

/** What 3, 4 or 5 reels in a row pay for a bet of 10, for each way. */
export const PAYS: Partial<Record<SymbolId, [number, number, number]>> = {
  brickPig: [7, 25, 100],
  woodPig: [5, 18, 60],
  strawPig: [5, 12, 40],
  pint: [4, 9, 25],
  brick: [3, 6, 18],
  log: [1, 4, 10],
  hay: [1, 4, 10],
}

export interface Win {
  symbol: SymbolId
  /** How many reels in a row, from the left. */
  count: number
  ways: number
  won: number
}

/** A win takes one matching symbol from each reel in a row, starting on the left. Every way to do that pays. */
export function winsOf(reels: SymbolId[][], bet: number): Win[] {
  return (Object.keys(PAYS) as SymbolId[]).flatMap((symbol) => {
    let ways = 1
    let count = 0
    for (const reel of reels) {
      const matches = reel.filter((s) => s === symbol || s === 'wild').length
      if (!matches) break
      ways *= matches
      count++
    }
    return count < 3 ? [] : [{ symbol, count, ways, won: (PAYS[symbol]![count - 3]! * ways * bet) / 10 }]
  })
}

/** This many wolves climb the mansion, and this many hard hats start free spins. */
export const WOLVES = 3
export const HATS = 6
export const FREE_SPINS = 6
/** This many hats during free spins add one more spin. */
export const MORE_HATS = 3

/** Prizes, times the bet. */
export const JACKPOTS = { mini: 20, minor: 50, major: 600, grand: 5000 }
export type Jackpot = keyof typeof JACKPOTS
export type Prize = number | Jackpot

/** Frames go from nothing to straw, wood, then brick. */
export const BRICK = 3
/** What a hat pays, times the bet, when there's nothing left to build. */
export const SPARE_HAT = 7.5
/** What the houses hide, times the bet, and how likely each is. Only one house at a time can hide a `climb`. */
export const HOUSES: { prize: Prize | 'climb'; weight: number }[][] = [
  [],
  [
    { prize: 0.5, weight: 60 },
    { prize: 1, weight: 30 },
    { prize: 1.5, weight: 10 },
  ],
  [
    { prize: 1.5, weight: 50 },
    { prize: 2, weight: 30 },
    { prize: 3, weight: 14 },
    { prize: 5, weight: 5 },
    { prize: 'mini', weight: 0.8 },
    { prize: 'minor', weight: 0.2 },
  ],
  [
    { prize: 7.5, weight: 60 },
    { prize: 10, weight: 20 },
    { prize: 15, weight: 7 },
    { prize: 25, weight: 3 },
    { prize: 75, weight: 0.5 },
    { prize: 'mini', weight: 3 },
    { prize: 'minor', weight: 0.5 },
    { prize: 'climb', weight: 6 },
  ],
]

export type FeatureKind = 'free' | 'touchUp' | 'home' | 'mansions'
/** The mansion, from the ground up, and how likely the climb is to stop at each floor. */
export const FLOORS: { prize: Prize | FeatureKind; weight: number }[] = [
  { prize: 5, weight: 2000 },
  { prize: 7.5, weight: 1600 },
  { prize: 10, weight: 1400 },
  { prize: 15, weight: 1000 },
  { prize: 20, weight: 700 },
  { prize: 30, weight: 500 },
  { prize: 50, weight: 120 },
  { prize: 75, weight: 60 },
  { prize: 'mini', weight: 500 },
  { prize: 'minor', weight: 120 },
  { prize: 'mansions', weight: 450 },
  { prize: 'home', weight: 700 },
  { prize: 'touchUp', weight: 980 },
  { prize: 250, weight: 9 },
  { prize: 350, weight: 5 },
  { prize: 500, weight: 3 },
  { prize: 'major', weight: 1.5 },
  { prize: 750, weight: 0.7 },
  { prize: 1500, weight: 0.4 },
  { prize: 4000, weight: 0.2 },
  { prize: 'grand', weight: 0.2 },
]

export const isFeature = (prize: Prize | FeatureKind): prize is FeatureKind => typeof prize === 'string' && !(prize in JACKPOTS)
export const worth = (prize: Prize) => (typeof prize === 'number' ? prize : JACKPOTS[prize])

/** What skipping straight to a bonus costs, in bets. */
export const BUY = { free: 20, climb: 22 }
export type Bought = keyof typeof BUY
export const costOf = (bet: number, buy?: Bought) => bet * (buy ? BUY[buy] : 1)

/** Spots go left to right, then down. */
export interface FeatureSpin {
  reels: SymbolId[][]
  wins: Win[]
  /** From the wins and spare hats together. */
  won: number
  /** The frame on every spot after this spin. */
  frames: number[]
  /** Whether it added one more spin. */
  more: boolean
}

export interface House {
  spot: number
  prize: Prize | 'climb'
  won: number
}

/** One part of a bonus. They play one after the other. Every `won` is in coins. */
export type Act =
  | { kind: 'climb'; floor: number; won: number }
  | { kind: FeatureKind; start: number[]; spins: FeatureSpin[]; houses: House[]; won: number }
