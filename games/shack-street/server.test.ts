import { expect, test } from 'vitest'
import { DAY_MS, isOver, NEWS_UP, SHORT_LIMIT, TICK_MS, TICKS, valueOf, worthOf, type Side } from './rules'
import { close, drawPrices, open, settle, view, type Day } from './server'

function randomFrom(seed: number) {
  let state = seed
  return () => (state = (state * 48271) % 2147483647) / 2147483647
}
const newDay = (seed = 1): Day => ({ day: 10, prices: drawPrices(randomFrom(seed)), trades: [] })
const at = (tick: number) => 10 * DAY_MS + tick * TICK_MS + 1

test('no way of trading beats the market, up or down', () => {
  const random = randomFrom(5)
  const plans: [Side, number, (value: number, tick: number) => boolean][] = [
    ['up', 0, () => false],
    ['up', 0, (value) => value >= 1.2],
    ['up', 70, (value) => value <= 0.8],
    ['down', 0, () => false],
    ['down', 0, (value) => value >= 1.2],
    ['down', 70, (value) => value <= 0.8],
  ]
  const totals = plans.map(() => 0)
  const days = 60_000
  for (let i = 0; i < days; i++) {
    const prices = drawPrices(random)
    plans.forEach(([side, from, done], plan) => {
      const start = prices[from]!
      let tick = from + 1
      while (tick < TICKS && !done(valueOf(side, start, prices[tick]!), tick) && !isOver(side, 200, start, prices[tick]!)) tick++
      const value = valueOf(side, start, prices[tick]!)
      if (value <= 0) throw new Error('A trade went below zero')
      totals[plan]! += value
    })
  }
  for (const total of totals) expect(Math.abs(total / days - 1)).toBeLessThan(0.02)
})

test('a short can never lose more than was put in', () => {
  expect(SHORT_LIMIT * (1 + NEWS_UP)).toBeLessThan(2)
  expect(worthOf('down', 100, 100, 50)).toBe(145)
  expect(worthOf('down', 100, 100, 100)).toBe(97)
  expect(worthOf('up', 100, 100, 200)).toBe(194)
})

test('trades open and close at the price of the moment, one at a time', () => {
  const day = newDay()
  open(day, 'a', 'A', 'down', 100, at(4))
  const { id } = day.trades[0]!
  expect(() => open(day, 'a', 'A', 'up', 100, at(5))).toThrow('Close')
  expect(() => open(day, 'b', 'B', 'up', 33, at(5))).toThrow('Pick')
  expect(() => close(day, 'b', id, at(5))).toThrow('already')
  expect(close(day, 'a', id, at(9)).won).toBe(worthOf('down', 100, day.prices[4]!, day.prices[9]!))
  expect(() => close(day, 'a', id, at(9))).toThrow('already')
  expect(() => open(day, 'a', 'A', 'up', 100, at(TICKS))).toThrow('closed')
})

test('the bell closes everything once', () => {
  const day = newDay()
  day.prices.fill(100)
  open(day, 'a', 'A', 'up', 100, at(0))
  open(day, 'b', 'B', 'down', 100, at(3))
  expect(settle(day, at(99))).toEqual([])
  expect(settle(day, at(TICKS))).toMatchObject([{ closedAt: TICKS, won: 97 }, { closedAt: TICKS, won: 97 }])
  expect(settle(day, at(TICKS))).toEqual([])
})

test('a short ends the moment it hits the limit, even if nobody was watching', () => {
  const day = newDay()
  day.prices.fill(100)
  day.prices[20] = 160
  open(day, 'a', 'A', 'down', 100, at(3))
  expect(settle(day, at(TICKS) + DAY_MS)).toMatchObject([{ closedAt: 20, forced: true, won: worthOf('down', 100, 100, 160) }])
})

test('a target closes the trade the moment it is reached', () => {
  const day = newDay()
  day.prices.fill(100)
  day.prices[8] = 125
  day.prices[9] = 130
  open(day, 'a', 'A', 'up', 100, at(3), 25)
  open(day, 'b', 'B', 'up', 100, at(3), 50)
  expect(settle(day, at(20))).toMatchObject([{ playerId: 'a', closedAt: 9, won: 126 }])
  expect(day.trades[0]!.forced).toBeUndefined()
  expect(() => open(day, 'c', 'C', 'up', 100, at(20), 7)).toThrow('Pick')
  open(day, 'c', 'C', 'up', 100, at(20), null)
  expect(day.trades.at(-1)!.target).toBeUndefined()
})

test('nobody sees the future or player ids', () => {
  const day = newDay()
  open(day, 'secret-id', 'A', 'up', 100, at(4))
  const seen = view(day, undefined, 'b', at(7))
  expect(seen.prices).toEqual(day.prices.slice(0, 8))
  expect(JSON.stringify(seen)).not.toContain('secret-id')
  expect(view(day, undefined, 'secret-id', at(7)).trades[0]!.mine).toBe(true)
})
