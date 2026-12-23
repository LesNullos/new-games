// Works out the odds. Only the tests use it: run them after changing any number in rules.ts or server.ts.
// Common things are played many times over. The mansion is worked out exactly, because its top floors are so rare.
import { BUY, FLOORS, HATS, isFeature, winsOf, WOLVES, worth, type FeatureKind } from './rules'
import { drawBase, playFeature } from './server'

export function randomFrom(seed: number) {
  let state = seed
  return () => (state = (state * 48271) % 2147483647) / 2147483647
}

export function odds(spins = 400_000, features = 25_000) {
  const random = randomFrom(2024)
  let won = 0
  let hits = 0
  let climbs = 0
  let frees = 0
  let bonuses = 0
  let hatsSeen = 0
  for (let i = 0; i < spins; i++) {
    const { reels } = drawBase(random)
    const all = reels.flat()
    const win = winsOf(reels, 10).reduce((sum, w) => sum + w.won, 0)
    const climb = all.filter((s) => s === 'wolf').length >= WOLVES
    const hats = all.filter((s) => s === 'hat').length
    won += win
    hits += +(win > 0)
    climbs += +climb
    frees += +(hats >= HATS)
    bonuses += +(climb || hats >= HATS)
    if (hats >= HATS) hatsSeen += hats
  }

  /** What a feature pays by itself, and how often it leads to a climb. */
  const play = (kind: FeatureKind, start: number) => {
    let sum = 0
    let again = 0
    for (let i = 0; i < features; i++) {
      const act = playFeature(kind, 10, Array.from({ length: start }, (_, n) => n * 2), random)
      sum += act.won / 10
      again += +act.houses.some((h) => h.prize === 'climb')
    }
    return { pays: sum / features, again: again / features }
  }
  const free = play('free', HATS)
  const inside = { free, touchUp: play('touchUp', 0), home: play('home', 0), mansions: play('mansions', WOLVES) }

  // A climb can lead to a feature that leads to another climb: climb = pays + again * climb
  const total = FLOORS.reduce((sum, f) => sum + f.weight, 0)
  let pays = 0
  let again = 0
  for (const { prize, weight } of FLOORS) {
    const chance = weight / total
    pays += chance * (isFeature(prize) ? inside[prize].pays : worth(prize))
    again += chance * (isFeature(prize) ? inside[prize].again : 0)
  }
  const climb = pays / (1 - again)
  const freeWorth = free.pays + free.again * climb
  const base = won / spins / 10
  const back = base + (climbs / spins) * climb + (frees / spins) * freeWorth
  return {
    total: back,
    base,
    hitRate: hits / spins,
    climb,
    free: freeWorth,
    inside,
    climbEvery: spins / climbs,
    freeEvery: spins / frees,
    bonusEvery: spins / bonuses,
    averageHats: hatsSeen / frees,
    bought: { free: freeWorth / BUY.free, climb: climb / BUY.climb },
  }
}
