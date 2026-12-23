import { expect, test } from 'vitest'
import { BET_MS, MAX, SHOW_MS, timeTo } from './rules'
import { advance, cashOut, cheer, finished, newRound, placeBet, RETURN, view } from './server'

/** A round where Peep falls at `crashAt`, with p1 and p2 in for 10 each. */
function round(crashAt: number) {
  const r = { ...newRound(1, 0, 0), crashAt }
  placeBet(r, 'p1', 'One', 1, 10, 0)
  placeBet(r, 'p2', 'Two', 1, 10, 0)
  return r
}
const at = (multiplier: number) => BET_MS + timeTo(multiplier) + 0.01

test('every cash-out plan returns about the same share', () => {
  const rounds = 100_000
  for (const target of [1.5, 2, 5, 20, MAX]) {
    let won = 0
    for (let i = 0; i < rounds; i++) {
      const r = newRound(1, 0, (i + 0.5) / rounds)
      placeBet(r, 'p', 'P', 1, 50, 0)
      if (target < MAX) cashOut(r, 'p', 1, at(target))
      advance(r, at(MAX), () => 0)
      won += r.bets[0]!.won ?? 0
    }
    expect(Math.abs(won / (rounds * 50) - RETURN)).toBeLessThan(0.02)
  }
})

test('everyone sees the same round, and the fall stays secret until it happens', () => {
  const r = round(3)
  const strip = (s: ReturnType<typeof view>) => ({ ...s, players: s.players.map((p) => ({ ...p, mine: false })) })
  expect(strip(view(r, 'p1', at(2)))).toEqual(strip(view(r, 'p2', at(2))))
  expect(view(r, 'p1', at(2.9))).toMatchObject({ crashedAt: undefined, nextAt: undefined })
  expect(view(r, 'p1', at(3)).crashedAt).toBe(3)
})

test('cashing out before the fall pays, after it does not', () => {
  const r = round(2)
  cashOut(r, 'p1', 1, at(1.9))
  cashOut(r, 'p1', 1, at(1.95))
  cashOut(r, 'p2', 1, at(2))
  expect(r.bets[0]).toMatchObject({ cashedAt: 1.9, won: 19 })
  expect(r.bets[1]!.won).toBeUndefined()
})

test('auto cash-out pays its exact height, but only if Peep gets past it', () => {
  const r = { ...newRound(1, 0, 0), crashAt: 3 }
  placeBet(r, 'a', 'A', 1, 10, 0, 2)
  placeBet(r, 'b', 'B', 1, 10, 0, 3)
  expect(() => placeBet(r, 'c', 'C', 1, 10, 0, 2.2)).toThrow('heights')
  placeBet(r, 'd', 'D', 1, 10, 0, null)
  expect(r.bets[2]!.auto).toBeUndefined()
  advance(r, at(1.9), () => 0)
  expect(r.bets[0]!.won).toBeUndefined()
  // Even when nobody was looking until much later
  advance(r, at(50), () => 0)
  expect(r.bets[0]).toMatchObject({ cashedAt: 2, won: 20 })
  expect(r.bets[1]!.won).toBeUndefined()
  expect(view(r, 'b', at(1.5)).players[0]!.auto).toBeUndefined()
})

test('bets close at takeoff, one each', () => {
  const r = round(2)
  placeBet(r, 'p1', 'One', 1, 50, 0)
  expect(r.bets).toHaveLength(2)
  expect(() => placeBet(r, 'p3', 'Three', 1, 10, BET_MS)).toThrow('Too late')
  expect(() => placeBet(r, 'p3', 'Three', 1, 7, 0)).toThrow()
})

test('the next round opens after the result', () => {
  const r = round(2)
  expect(advance(r, at(2) + SHOW_MS - 10, () => 0)).toBe(r)
  expect(advance(r, at(2) + SHOW_MS, () => 0)).toMatchObject({ id: 2, history: [2], bets: [] })
})

test('flights keep going back to back when nobody is watching', () => {
  let n = 0
  const random = () => (n++ % 10) / 10
  const hours = 3 * 3_600_000
  const r = advance(round(2), hours, random)
  expect(r.id).toBeGreaterThan(400)
  expect(r.history).toHaveLength(6)
  // Whatever the moment, a round is on: betting, flying or showing the result.
  expect(r.startAt - BET_MS).toBeLessThanOrEqual(hours)
  expect(r.startAt + timeTo(Math.min(MAX, r.crashAt)) + SHOW_MS).toBeGreaterThan(hours)
  // The next one opens exactly when this one closes.
  const closes = r.startAt + timeTo(Math.min(MAX, r.crashAt)) + SHOW_MS
  expect(advance(r, closes + 1, random).startAt).toBeCloseTo(closes + BET_MS, 3)
})

test('everyone sees a cheer once, and nobody can flood the flight', () => {
  const r = round(3)
  cheer(r, 'p1', 'One', '🔥', 1000)
  cheer(r, 'p1', 'One', '🔥', 1100)
  cheer(r, 'p3', 'Three', '😱', 1100)
  expect(() => cheer(r, 'p2', 'Two', 'hello', 1200)).toThrow('Unknown')
  const [a, b] = view(r, 'p1', 1200).cheers
  expect(a).toMatchObject({ name: 'One', mine: true })
  expect(b).toMatchObject({ name: 'Three', emoji: '😱', mine: false })
  expect(b!.id).toBeGreaterThan(a!.id)
  expect(JSON.stringify(view(r, 'p1', 1200))).not.toContain('playerId')
  expect(view(r, 'p1', 9000).cheers).toEqual([])
})

test('a lost bet is finished only once Peep has fallen', () => {
  const r = round(2)
  cashOut(r, 'p1', 1, at(1.5))
  expect(finished(r, at(1.9)).map((b) => b.playerId)).toEqual(['p1'])
  expect(finished(r, at(2)).map((b) => b.won)).toEqual([15, undefined])
})
