import { expect, test } from 'vitest'
import { odds, randomFrom } from './odds'
import { BETS, BRICK, FLOORS, isFeature, PAYS, winsOf, type FeatureKind } from './rules'
import { playFeature, spin } from './server'

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0)

test('about 96% of the bets comes back, and bought bonuses are no better', () => {
  const { total, bought } = odds()
  expect(total).toBeGreaterThan(0.94)
  expect(total).toBeLessThan(0.98)
  for (const back of Object.values(bought)) {
    expect(back).toBeGreaterThan(0.92)
    expect(back).toBeLessThan(0.98)
  }
}, 30_000)

test('every way from the left pays, with wilds standing in', () => {
  const wins = winsOf([['hay', 'hay', 'pint'], ['wild', 'hay', 'log'], ['hay', 'log', 'log'], ['brick', 'log', 'log'], ['hay', 'hay', 'hay']], 10)
  expect(wins).toEqual([{ symbol: 'hay', count: 3, ways: 4, won: 4 * PAYS.hay![0] }])
  expect(winsOf([['hat', 'wolf', 'hat'], ['wild', 'wild', 'hat'], ['hat', 'wild', 'wolf'], ['hat', 'hat', 'hat'], ['hat', 'hat', 'hat']], 10)).toEqual([])
})

test('frames only go up, hats add spins, and houses match the frames', () => {
  const random = randomFrom(5)
  for (const kind of ['free', 'touchUp', 'home', 'mansions'] as FeatureKind[]) {
    for (let i = 0; i < 400; i++) {
      const act = playFeature(kind, 10, [0, 4, 7], random)
      expect(act.start).toHaveLength(kind === 'home' ? 20 : 15)
      expect(act.spins).toHaveLength(6 + act.spins.filter((s) => s.more).length)
      let before = act.start
      for (const spin of act.spins) {
        expect(spin.frames.every((level, spot) => level >= before[spot]! && level <= BRICK)).toBe(true)
        before = spin.frames
      }
      expect(act.houses.map((h) => h.spot)).toEqual([...before.keys()].filter((spot) => before[spot]))
      expect(act.houses.filter((h) => h.prize === 'climb').length).toBeLessThan(2)
      expect(act.won).toBe(sum([...act.spins, ...act.houses].map((s) => s.won)))
    }
  }
})

test('a climb that stops at a feature plays it, and everything adds up', () => {
  const random = randomFrom(8)
  for (let i = 0; i < 1500; i++) {
    const { acts, wins, won, reels } = spin(10, random, 'climb')
    expect(reels.flat().filter((s) => s === 'wolf')).toHaveLength(3)
    expect(acts[0]!.kind).toBe('climb')
    acts.forEach((act, n) => {
      if (act.kind !== 'climb') return
      const { prize } = FLOORS[act.floor]!
      expect(acts[n + 1]?.kind).toBe(isFeature(prize) ? prize : undefined)
    })
    expect(won).toBe(sum([...wins, ...acts].map((w) => w.won)))
  }
  const free = spin(10, random, 'free')
  expect(free.reels.flat().filter((s) => s === 'hat')).toHaveLength(6)
  expect(free.acts[0]!.kind).toBe('free')
})

test('coins are always whole, wilds stay off the outer reels, and the builder only throws hats', () => {
  const random = randomFrom(11)
  for (let i = 0; i < 20_000; i++) {
    const { won, reels, thrown } = spin(BETS[i % 4]!, random)
    expect(Number.isInteger(won)).toBe(true)
    expect([...reels[0]!, ...reels[4]!]).not.toContain('wild')
    for (const { spot, under } of thrown) {
      expect(reels[spot % 5]![Math.floor(spot / 5)]).toBe('hat')
      expect(['hat', 'wolf']).not.toContain(under)
    }
  }
  expect(() => spin(7, random)).toThrow()
})
