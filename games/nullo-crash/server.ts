// Server only: it knows when Peep falls. The page must never import this file.
import type { CrashState } from './game'
import { AUTOS, BET_MS, BETS, CHEER_MS, CHEERS, MAX, multiplierAt, SHOW_MS, timeTo } from './rules'

/** Share of the bets that comes back to players over time. */
export const RETURN = 0.97

export interface Round {
  id: number
  startAt: number
  /** Secret until the round is over. */
  crashAt: number
  bets: { playerId: string; name: string; amount: number; auto?: number; cashedAt?: number; won?: number }[]
  history: number[]
  cheers: { id: number; playerId: string; name: string; emoji: string; at: number }[]
}

/** `random` is from 0 up to, but not including, 1. */
export function newRound(id: number, opensAt: number, random: number, history: number[] = []): Round {
  const crashAt = Math.max(1, Math.floor((RETURN / (1 - random)) * 100) / 100)
  return { id, startAt: opensAt + BET_MS, crashAt, bets: [], history, cheers: [] }
}

const top = (round: Round) => Math.min(MAX, round.crashAt)
const endAt = (round: Round) => round.startAt + timeTo(top(round))

function pay(bet: Round['bets'][number], multiplier: number) {
  bet.cashedAt = multiplier
  bet.won = Math.floor(bet.amount * multiplier + 1e-9)
}

const DAY = 86_400_000

/**
 * Call before every request. Gives back the round being played right now, which may be a new one. Rounds follow each
 * other day and night: if nobody was looking for a while, this plays out the ones that were missed.
 */
export function advance(round: Round | undefined, now: number, random: () => number): Round {
  if (!round) return newRound(1, now, random())
  for (const bet of round.bets) {
    const { auto } = bet
    if (bet.cashedAt === undefined && auto && auto < round.crashAt && now >= round.startAt + timeTo(auto)) pay(bet, auto)
  }
  if (round.crashAt > MAX && now >= endAt(round)) {
    for (const bet of round.bets) if (bet.cashedAt === undefined) pay(bet, MAX)
  }
  // After a very long break, just start again.
  if (now - round.startAt > DAY) return newRound(round.id + 1, now, random(), round.history)
  let current = round
  while (now >= endAt(current) + SHOW_MS) {
    const history = [top(current), ...current.history].slice(0, 6)
    current = newRound(current.id + 1, endAt(current) + SHOW_MS, random(), history)
  }
  return current
}

export function placeBet(round: Round, playerId: string, name: string, roundId: number, amount: number, now: number, auto?: number | null) {
  if (!BETS.includes(amount)) throw new Error('Pick one of the bets.')
  // No height arrives as null when it's sent as JSON
  if (auto != null && !AUTOS.includes(auto)) throw new Error('Pick one of the heights.')
  if (round.bets.some((b) => b.playerId === playerId)) return
  if (roundId !== round.id || now >= round.startAt) throw new Error('Too late, Peep already took off.')
  round.bets.push({ playerId, name, amount, auto: auto ?? undefined })
}

/** Pays the height at the moment the server hears about it. A repeated tap does nothing. */
export function cashOut(round: Round, playerId: string, roundId: number, now: number) {
  const bet = round.bets.find((b) => b.playerId === playerId)
  if (!bet || roundId !== round.id || bet.cashedAt !== undefined) return
  if (now < round.startAt || now >= endAt(round)) return
  pay(bet, multiplierAt(now - round.startAt))
}

/** Bets whose result is known: `won` is what to pay, or nothing if it was lost. Call `advance` first. */
export const finished = (round: Round, now: number) => round.bets.filter((b) => b.won !== undefined || now >= endAt(round))

/** Anyone can cheer, also without a bet. Too many at once are dropped. */
export function cheer(round: Round, playerId: string, name: string, emoji: string, now: number) {
  if (!CHEERS.includes(emoji)) throw new Error('Unknown reaction.')
  if (round.cheers.some((c) => c.playerId === playerId && now - c.at < CHEER_MS)) return
  const id = (round.cheers.at(-1)?.id ?? round.id * 10_000) + 1
  round.cheers = [...round.cheers, { id, playerId, name, emoji, at: now }].slice(-30)
}

/** What a player may see. */
export function view(round: Round, playerId: string, now: number): CrashState {
  const over = now >= endAt(round)
  return {
    serverNow: now,
    round: round.id,
    startAt: round.startAt,
    players: round.bets.map((b) => ({
      name: b.name,
      bet: b.amount,
      mine: b.playerId === playerId,
      auto: b.playerId === playerId ? b.auto : undefined,
      cashedAt: b.cashedAt,
      won: b.won,
    })),
    crashedAt: over ? top(round) : undefined,
    nextAt: over ? endAt(round) + SHOW_MS : undefined,
    history: round.history,
    cheers: round.cheers.filter((c) => now - c.at < 4000).map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, mine: c.playerId === playerId })),
  }
}
