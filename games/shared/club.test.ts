import { expect, test } from 'vitest'
import { betRecord } from './club'
import { announce, feedPot, newClub, pay, POT_START, react, recordBet, recordScore, roll, sharePot, take, view, weekOf } from './clubServer'

const NOW = Date.UTC(2026, 11, 22, 17)
const DAY = 86_400_000
function club() {
  const c = newClub(NOW)
  for (const id of ['a', 'b']) c.accounts.push({ id, name: id.toUpperCase(), coins: 1000, week: 0, played: false })
  return c
}

test('nobody can spend what they do not have', () => {
  const c = club()
  take(c, 'a', 900)
  expect(() => take(c, 'a', 101)).toThrow('You need 1 more')
  expect(view(c, 'a', NOW).coins).toBe(100)
})

test('the pot grows with bets, and the closest pours share it', () => {
  const c = club()
  feedPot(c, 50)
  feedPot(c, 50)
  expect(view(c, 'a', NOW).pot).toBe(POT_START + 1)
  sharePot(c, 'monday', [], NOW)
  expect(view(c, 'a', NOW)).toMatchObject({ pot: POT_START + 1, jackpot: undefined })
  // Only two pours: third place's part stays in
  sharePot(c, 'tuesday', ['b', 'a'], NOW)
  const after = view(c, 'a', NOW)
  expect(after.jackpot).toEqual({ day: 'tuesday', shares: [{ name: 'B', won: 250, mine: false }, { name: 'A', won: 150, mine: true }] })
  expect(after).toMatchObject({ coins: 1150, pot: 101 + POT_START })
  expect(view(c, 'b', NOW).coins).toBe(1250)
})

test('weeks start on Monday and crown last week', () => {
  expect(weekOf(NOW)).toBe('2026-12-21')
  expect(weekOf(Date.UTC(2026, 11, 28, 4, 30))).toBe('2026-12-21')
  expect(weekOf(Date.UTC(2026, 11, 28, 5, 30))).toBe('2026-12-28')
  const c = club()
  take(c, 'a', 100)
  pay(c, 'b', 100)
  expect(view(c, 'a', NOW).week.map((r) => r.name)).toEqual(['B', 'A'])
  roll(c, NOW + 7 * DAY)
  expect(view(c, 'a', NOW)).toMatchObject({ week: [], lastWeek: { best: 'B', worst: 'A' } })
})

test('personal bests only come from wins, and streaks end with a loss', () => {
  const c = club()
  const play = (won: number) => recordBet(c, 'a', 'Plinko', 10, won)
  ;[25, 12, 10].forEach(play)
  expect(view(c, 'a', NOW).records.Plinko).toEqual({ best: 2.5, text: '2.5x', streak: 2, bestStreak: 2 })
  play(5)
  play(60)
  roll(c, NOW + 7 * DAY)
  expect(view(c, 'a', NOW).records.Plinko).toEqual({ best: 6, text: '6x', streak: 1, bestStreak: 2 })
  expect(betRecord(undefined, 10, 3).best).toBe(0)
  recordScore(c, 'a', 'Split the G', 97, '97%')
  recordScore(c, 'a', 'Split the G', 80, '80%')
  expect(view(c, 'a', NOW).records['Split the G']).toMatchObject({ text: '97%', streak: 0 })
  expect(view(c, 'b', NOW).records).toEqual({})
})

test('one reaction each, and ids and other balances stay private', () => {
  const c = club()
  announce(c, 'a', 'Plinko', '30x', 300, NOW)
  react(c, 'b', 1, '🔥')
  react(c, 'b', 1, '💀')
  expect(view(c, 'a', NOW).wins[0]!.reactions).toEqual({ '🔥': [], '💀': ['B'] })
  react(c, 'b', 1, '💀')
  expect(view(c, 'a', NOW).best!.reactions['💀']).toEqual([])
  expect(JSON.stringify(view(c, 'a', NOW))).not.toContain('playerId')
})
