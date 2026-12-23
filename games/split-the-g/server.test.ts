import { expect, test } from 'vitest'
import { closeDay, dayOf, finish, LATE_MS, resetsAt, start, view, type Day } from './server'

const day = (key = '2026-12-22'): Day => ({ key, pours: [] })

test('a day closes once, a little after midnight', () => {
  const d = day()
  const midnight = resetsAt(Date.UTC(2026, 11, 22, 17))
  for (const [id, stop] of [['p1', 1000], ['p2', 5000], ['p3', 1e6], ['p4', 5200]] as const) {
    start(d, id, id, id, 11, midnight - 2e6)
    if (id !== 'p4') finish([d], id, id, stop, midnight - 1)
  }
  expect(closeDay(d, midnight + LATE_MS - 1)).toBeUndefined()
  finish([d], 'p4', 'p4', 5200, midnight + 1000)
  const board = view(d, undefined, 'p1', midnight).board
  const names = board.filter((e) => e.score > 0).map((e) => e.name)
  expect(names.length).toBeGreaterThan(0)
  expect(names).not.toContain('p3')
  expect(closeDay(d, midnight + LATE_MS)).toEqual(names)
  expect(closeDay(d, midnight + LATE_MS)).toBeUndefined()
  start(d, 'p5', 'p5', 'p5', 11, midnight - 9000)
  expect(() => finish([d], 'p5', 'p5', 5000, midnight + LATE_MS)).toThrow('gone')
})

test('one pour a day, and leaving halfway gives the same one back', () => {
  const d = day()
  const first = start(d, 'p1', 'One', 'a', 11, 0)
  expect(start(d, 'p1', 'One', 'b', 22, 50)).toEqual(first)
  finish([d], 'p1', 'a', 3000, 9000)
  expect(() => start(d, 'p1', 'One', 'c', 33, 9999)).toThrow('already poured')
})

test('sending a pour again, or a different one, changes nothing', () => {
  const d = day()
  start(d, 'p1', 'One', 'a', 11, 0)
  finish([d], 'p1', 'a', 3000, 9000)
  const before = view(d, undefined, 'p1', 9000)
  finish([d], 'p1', 'a', 4000, 9000)
  expect(view(d, undefined, 'p1', 9000)).toEqual(before)
})

test('refuses other people\'s pours and impossible times', () => {
  const d = day()
  start(d, 'p1', 'One', 'a', 11, 1000)
  expect(() => finish([d], 'p2', 'a', 3000, 9000)).toThrow()
  expect(() => finish([d], 'p1', 'a', 3000, 2000)).toThrow()
})

test('the board is best first and only shows finished pours', () => {
  const d = day()
  for (const [i, ms] of [1000, 3500, 2500].entries()) {
    start(d, `p${i}`, `P${i}`, `${i}`, 5, 0)
    finish([d], `p${i}`, `${i}`, ms, 9000)
  }
  start(d, 'late', 'Late', 'z', 5, 0)
  const { board } = view(d, d, 'p1', 9000)
  expect(board).toHaveLength(3)
  expect(board.map((e) => e.score)).toEqual(board.map((e) => e.score).sort((a, b) => b - a))
  expect(board.filter((e) => e.mine).map((e) => e.name)).toEqual(['P1'])
  expect(view(d, d, 'p1', 9000).champion?.name).toBe(board[0]!.name)
})

test('results stay hidden until you have poured', () => {
  const d = day()
  start(d, 'p1', 'One', 'a', 11, 0)
  finish([d], 'p1', 'a', 3000, 9000)
  start(d, 'p2', 'Two', 'b', 22, 0)
  expect(view(d, undefined, 'p2', 9000)).toMatchObject({ poured: 1, board: [] })
  finish([d], 'p2', 'b', 3000, 9000)
  expect(view(d, undefined, 'p2', 9000).board).toHaveLength(2)
})

test('days change at midnight in Toronto, all year', () => {
  expect(dayOf(Date.parse('2026-12-23T04:59:00Z'))).toBe('2026-12-22')
  const next = (iso: string) => new Date(resetsAt(Date.parse(iso))).toISOString()
  expect(next('2026-12-22T22:00:00Z')).toBe('2026-12-23T05:00:00.000Z')
  expect(next('2026-07-01T12:00:00Z')).toBe('2026-07-02T04:00:00.000Z')
  expect(next('2027-03-14T12:00:00Z')).toBe('2027-03-15T04:00:00.000Z')
  expect(next('2026-11-01T12:00:00Z')).toBe('2026-11-02T05:00:00.000Z')
})
