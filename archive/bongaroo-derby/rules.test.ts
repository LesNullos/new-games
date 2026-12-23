import { expect, test } from 'vitest'
import type { Runner } from './game'
import { createRace, oddsOf, progressAt, RACE_MS, raceTime } from './rules'
import { drawOrder, nextLockAt } from './server'

const runners: Runner[] = [5, 3, 1, 1].map((strength, i) => ({ id: `r${i}`, name: '', color: '', strength }))
const nine = Array.from({ length: 9 }, (_, i) => `r${i}`)

test('runners win as often as their odds say', () => {
  // A fixed generator, so this test can't fail by bad luck.
  let state = 1
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647
  const wins: Record<string, number> = {}
  for (let i = 0; i < 40_000; i++) {
    const order = drawOrder(runners, random)
    expect(new Set(order).size).toBe(4)
    wins[order[0]!] = (wins[order[0]!] ?? 0) + 1
  }
  for (const r of runners) expect(wins[r.id]! / 40_000).toBeCloseTo(r.strength / 10, 1)
})

test('the house never pays more than it should', () => {
  for (const r of runners) expect(oddsOf(runners, r.id) * (r.strength / 10)).toBeLessThanOrEqual(0.95 + 1e-9)
  expect(oddsOf(runners, 'r0')).toBe(1.9)
})

test('every race ends in the drawn order, on time, with nobody running backwards', () => {
  for (let seed = 0; seed < 100; seed++) {
    const lanes = createRace(seed, nine)
    lanes.forEach((lane, i) => {
      if (i) expect(lane.finishMs).toBeGreaterThan(lanes[i - 1]!.finishMs)
      expect(lane.finishMs).toBeLessThan(raceTime(RACE_MS))
      let last = 0
      for (let ms = 0; ms < lane.finishMs; ms += 200) {
        const now = progressAt(lane, ms)
        expect(now).toBeGreaterThanOrEqual(last)
        expect(now).toBeLessThan(1)
        last = now
      }
      expect(progressAt(lane, lane.finishMs)).toBe(1)
    })
  }
})

test('the slow motion never jumps or runs backwards', () => {
  for (let ms = 0; ms < RACE_MS; ms += 10) {
    const step = raceTime(ms + 10) - raceTime(ms)
    expect(step).toBeGreaterThan(3)
    expect(step).toBeLessThan(10.001)
  }
})

test('races are close: the lead changes hands', () => {
  let changes = 0
  for (let seed = 0; seed < 100; seed++) {
    const lanes = createRace(seed, nine)
    let leader = ''
    for (let ms = 1500; ms < 22_000; ms += 250) {
      const front = lanes.reduce((a, b) => (progressAt(b, ms) > progressAt(a, ms) ? b : a)).id
      if (leader && front !== leader) changes++
      leader = front
    }
  }
  expect(changes / 100).toBeGreaterThan(3)
})

test('bets lock at 9 pm in Toronto all year', () => {
  const next = (iso: string) => new Date(nextLockAt(Date.parse(iso))).toISOString()
  expect(next('2026-12-22T22:00:00Z')).toBe('2026-12-23T02:00:00.000Z')
  expect(next('2026-07-01T12:00:00Z')).toBe('2026-07-02T01:00:00.000Z')
  expect(next('2026-12-23T02:00:00Z')).toBe('2026-12-24T02:00:00.000Z')
  expect(next('2027-03-14T03:00:00Z')).toBe('2027-03-15T01:00:00.000Z')
})
