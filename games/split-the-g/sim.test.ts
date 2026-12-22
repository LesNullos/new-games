import { expect, test } from 'vitest'
import { createPour, FALL_MS, FULL, judge, landedAt, levelAt, TARGET } from './sim'

const seeds = Array.from({ length: 200 }, (_, i) => i * 7919)

/** First millisecond at which the pour reaches a level. */
function timeTo(seed: number, level: number) {
  const pour = createPour(seed)
  let ms = 0
  while (levelAt(pour, ms) < level) ms++
  return ms
}

test('same seed and stop time give the same verdict', () => {
  for (const seed of seeds) expect(judge(seed, 3210)).toEqual(judge(seed, 3210))
})

test('the level only goes up', () => {
  for (const seed of seeds) {
    const pour = createPour(seed)
    for (let ms = 0; ms < 9000; ms += 50) {
      expect(levelAt(pour, ms + 50)).toBeGreaterThanOrEqual(levelAt(pour, ms))
    }
  }
})

test('every pour can be split, in a playable amount of time', () => {
  for (const seed of seeds) {
    const ms = timeTo(seed, TARGET)
    expect(ms).toBeGreaterThan(2000)
    expect(ms).toBeLessThan(6500)
    expect(judge(seed, ms).score).toBeGreaterThan(99.5)
  }
})

test('beer still in the air lands after you stop, and counts', () => {
  for (const seed of seeds) {
    const pour = createPour(seed)
    const stop = timeTo(seed, TARGET)
    const seen = landedAt(pour, stop, stop)
    const final = landedAt(pour, stop + FALL_MS, stop)
    expect(final - seen).toBeGreaterThan(1)
    expect(landedAt(pour, stop + 5000, stop)).toBe(final)
    expect(judge(seed, stop).offBy).toBeCloseTo(final - TARGET, 1)
  }
})

test('closer beats further, and a spill scores zero', () => {
  const close = judge(1, timeTo(1, TARGET + 1))
  const far = judge(1, timeTo(1, TARGET + 5))
  expect(close.score).toBeGreaterThan(far.score)
  expect(judge(1, timeTo(1, FULL))).toMatchObject({ score: 0, spilled: true })
})

test('refuses nonsense stop times', () => {
  expect(() => judge(1, NaN)).toThrow()
  expect(() => judge(1, -5)).toThrow()
})
