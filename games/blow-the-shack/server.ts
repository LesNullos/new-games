// Server only: the page plays back what this decides.
import type { Spin } from './game'
import {
  BETS,
  BRICK,
  BUY,
  FLOORS,
  FREE_SPINS,
  HATS,
  HOUSES,
  isFeature,
  MORE_HATS,
  REELS,
  SPARE_HAT,
  winsOf,
  WOLVES,
  worth,
  type Act,
  type Bought,
  type FeatureKind,
  type FeatureSpin,
  type SymbolId,
} from './rules'

type Random = () => number
type Weights = Partial<Record<SymbolId | 'mystery', number>>

/** How often each symbol lands. Every `mystery` on the reels turns into the same symbol. Wilds stay off the first and last reels. */
export const BASE: Weights = {
  wild: 28, wolf: 28, hat: 106, mystery: 50, brickPig: 60, woodPig: 70, strawPig: 80, pint: 110, brick: 125, log: 150, hay: 150,
}
export const FEATURE: Weights = { ...BASE, wolf: 0, hat: 55 }
/** How often the builder pig shows up. He throws 1 to 5 hats, each on its own reel. */
export const BUILDER = 0.035

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0)
const reelOf = (spot: number) => spot % REELS
const rowOf = (spot: number) => Math.floor(spot / REELS)
const spotsWith = (reels: SymbolId[][], symbol: SymbolId) =>
  reels.flatMap((reel, x) => reel.flatMap((s, row) => (s === symbol ? [row * REELS + x] : []))).sort((a, b) => a - b)

function pick<T>(from: T[], random: Random): T {
  return from[Math.floor(random() * from.length)]!
}
function pickWeighted<T extends { weight: number }>(from: T[], random: Random): T {
  let left = random() * sum(from.map((f) => f.weight))
  return from.find((f) => (left -= f.weight) < 0) ?? from[0]!
}
function pickSome<T>(from: T[], count: number, random: Random): T[] {
  const left = [...from]
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(random() * left.length), 1)[0]!)
}

const inner = (weights: Weights) => Object.entries(weights).map(([id, weight]) => ({ id: id as SymbolId | 'mystery', weight }))
const outer = (weights: Weights) => inner(weights).filter((s) => s.id !== 'wild')
const baseReels = [outer(BASE), inner(BASE)] as const
const featureReels = [outer(FEATURE), inner(FEATURE)] as const

function drawReels([edge, middle]: typeof baseReels, rows: number, mysteries: SymbolId[], random: Random): SymbolId[][] {
  const mystery = pick(mysteries, random)
  return Array.from({ length: REELS }, (_, x) =>
    Array.from({ length: rows }, () => {
      const { id } = pickWeighted(x === 0 || x === REELS - 1 ? edge : middle, random)
      return id === 'mystery' ? mystery : id
    }),
  )
}

/** Free spins that build houses. `spots` are the hats or wolves that started it. */
export function playFeature(kind: FeatureKind, bet: number, spots: number[], random: Random): Extract<Act, { houses: unknown }> {
  const rows = kind === 'home' ? 4 : 3
  const every = Array.from({ length: rows * REELS }, (_, i) => i)
  const frames = every.map(() => 0)
  if (kind === 'free') spots.forEach((spot) => (frames[spot] = 1))
  else if (kind === 'mansions') spots.forEach((spot) => (frames[spot] = BRICK))
  else if (kind === 'home') pickSome(every, 5 + Math.floor(random() * 6), random).forEach((spot) => (frames[spot] = 1))
  else {
    for (const reel of pickSome([0, 1, 2, 3, 4], 2 + Math.floor(random() * 4), random)) {
      const own = every.filter((spot) => reelOf(spot) === reel)
      pickSome(own, 2 + Math.floor(random() * 2), random).forEach((spot) => (frames[spot] = 1))
    }
  }
  const start = [...frames]

  /** Builds with one hat. Returns what it pays when there's nothing left to build. */
  const build = (spot: number) => {
    const target = frames[spot]! < BRICK ? spot : other()
    if (target === undefined) return SPARE_HAT * bet
    frames[target] = kind === 'mansions' ? BRICK : frames[target]! + 1
    return 0
  }
  /** A hat on brick helps another spot: the one closest to brick. */
  const other = () => {
    for (const level of kind === 'mansions' ? [0] : [2, 1, 0]) {
      const ready = every.filter((spot) => frames[spot] === level)
      if (ready.length) return pick(ready, random)
    }
  }

  const spins: FeatureSpin[] = []
  for (let left = FREE_SPINS; left > 0; left--) {
    const reels = drawReels(featureReels, rows, ['brickPig', 'woodPig', 'strawPig', 'pint', 'brick'], random)
    const wins = winsOf(reels, bet)
    const hats = spotsWith(reels, 'hat')
    const spare = sum(hats.map(build))
    const more = hats.length >= MORE_HATS
    if (more) left++
    spins.push({ reels, wins, won: sum(wins.map((w) => w.won)) + spare, frames: [...frames], more })
  }

  let climbs = false
  const houses = every
    .filter((spot) => frames[spot])
    .map((spot) => {
      const { prize } = pickWeighted(HOUSES[frames[spot]!]!.filter((h) => !climbs || h.prize !== 'climb'), random)
      if (prize === 'climb') climbs = true
      return { spot, prize, won: prize === 'climb' ? 0 : worth(prize) * bet }
    })
  return { kind, start, spins, houses, won: sum([...spins, ...houses].map((s) => s.won)) }
}

/** A feature, and the climb after it if a house hid one. */
function runFeature(kind: FeatureKind, bet: number, spots: number[], random: Random): Act[] {
  const act = playFeature(kind, bet, spots, random)
  return act.houses.some((h) => h.prize === 'climb') ? [act, ...climb(bet, undefined, random)] : [act]
}

/** Climbs the mansion, and plays the feature if it stops at one. */
function climb(bet: number, wolves: number[] | undefined, random: Random): Act[] {
  const stop = pickWeighted(FLOORS, random)
  const floor = FLOORS.indexOf(stop)
  if (!isFeature(stop.prize)) return [{ kind: 'climb', floor, won: worth(stop.prize) * bet }]
  const spots = wolves ?? pickSome(Array.from({ length: 15 }, (_, i) => i), 3, random)
  return [{ kind: 'climb', floor, won: 0 }, ...runFeature(stop.prize, bet, spots, random)]
}

/** The reels of a normal spin, before any bonus. */
export function drawBase(random: Random): Pick<Spin, 'reels' | 'thrown'> {
  const reels = drawReels(baseReels, 3, ['brickPig', 'woodPig', 'strawPig'], random)
  const thrown: Spin['thrown'] = []
  if (random() < BUILDER && spotsWith(reels, 'hat').length < HATS) {
    for (const x of pickSome([0, 1, 2, 3, 4], 1 + Math.floor(random() * 5), random)) {
      const rows = [0, 1, 2].filter((row) => !['hat', 'wolf'].includes(reels[x]![row]!))
      if (!rows.length) continue
      const row = pick(rows, random)
      thrown.push({ spot: row * REELS + x, under: reels[x]![row]! })
      reels[x]![row] = 'hat'
    }
  }
  return { reels, thrown }
}

/** Reels that land exactly what was paid for. */
function drawBought(buy: Bought, random: Random): Pick<Spin, 'reels' | 'thrown'> {
  const plain = (s: { id: string }) => s.id !== 'hat' && s.id !== 'wolf'
  const reels = drawReels([baseReels[0].filter(plain), baseReels[1].filter(plain)], 3, ['brickPig', 'woodPig', 'strawPig'], random)
  const spots = Array.from({ length: 15 }, (_, i) => i)
  for (const spot of pickSome(spots, buy === 'free' ? HATS : WOLVES, random)) {
    reels[reelOf(spot)]![rowOf(spot)] = buy === 'free' ? 'hat' : 'wolf'
  }
  return { reels, thrown: [] }
}

/** `random` gives numbers from 0 up to, but not including, 1. */
export function spin(bet: number, random: Random, buy?: Bought): Spin {
  if (!BETS.includes(bet)) throw new Error('Pick one of the bets.')
  if (buy && !Object.hasOwn(BUY, buy)) throw new Error('Unknown bonus.')
  const { reels, thrown } = buy ? drawBought(buy, random) : drawBase(random)
  const wins = winsOf(reels, bet)
  const wolves = spotsWith(reels, 'wolf')
  const hats = spotsWith(reels, 'hat')
  const acts = [
    ...(wolves.length >= WOLVES ? climb(bet, wolves, random) : []),
    ...(hats.length >= HATS ? runFeature('free', bet, hats, random) : []),
  ]
  return { reels, thrown, wins, acts, won: sum([...wins, ...acts].map((w) => w.won)) }
}
