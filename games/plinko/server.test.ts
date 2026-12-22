import { expect, test } from 'vitest'
import { BETS, ROWS, SLOTS } from './rules'
import { drop } from './server'

test('every possible path together pays back 95 to 96%, for every bet', () => {
  for (const bet of BETS) {
    let won = 0
    for (let n = 0; n < 2 ** ROWS; n++) {
      let row = 0
      won += drop(bet, () => ((n >> row++) & 1 ? 0 : 0.9)).won
    }
    const share = won / (bet * 2 ** ROWS)
    expect(share).toBeGreaterThan(0.95)
    expect(share).toBeLessThan(0.96)
  }
})

test('there is a slot for every path, and the board is even', () => {
  expect(SLOTS).toHaveLength(ROWS + 1)
  expect([...SLOTS].reverse()).toEqual(SLOTS)
  expect(drop(10, () => 0)).toMatchObject({ won: 300 })
})

test('refuses bets that are not on the list', () => {
  expect(() => drop(7, Math.random)).toThrow()
})
