import type { ShackApi, Spin } from '../games/blow-the-shack/game'
import { spin } from '../games/blow-the-shack/server'
import type { CrashApi } from '../games/nullo-crash/game'
import * as crash from '../games/nullo-crash/server'
import type { Drop, PlinkoApi } from '../games/plinko/game'
import { drop as plinkoDrop } from '../games/plinko/server'
import type { MarketApi } from '../games/shack-street/game'
import * as market from '../games/shack-street/server'
import type { SplitTheGApi } from '../games/split-the-g/game'
import * as split from '../games/split-the-g/server'
import { createPour, judge, levelAt, TARGET } from '../games/split-the-g/sim'

// Pretends to be the site's server. It runs inside `npm run dev`, so every phone and tab on it plays together.
// Everything is forgotten when it restarts, and the coins are fake.

export interface Player {
  id: string
  name: string
}

// Split the G is once a day. "Skip to tomorrow" in the menu moves this clock ahead.
let skipped = 0
const days: split.Day[] = []

function dayNow() {
  const now = Date.now() + skipped
  const key = split.dayOf(now)
  if (days[0]?.key !== key) {
    const pours = ['Bot Bob', 'Bot Zoe', 'Bot Max', 'Bot Lou', 'Bot Kim'].map((name) => {
      const seed = Math.floor(Math.random() * 2 ** 32)
      const aim = TARGET + (Math.random() + Math.random() - 1) * 14
      const pour = createPour(seed)
      let stopMs = 0
      while (levelAt(pour, stopMs) < aim) stopMs += 5
      return { id: name, playerId: name, name, seed, startedAt: now, verdict: judge(seed, stopMs) }
    })
    days.unshift({ key, pours })
    days.length = Math.min(days.length, 2)
  }
  return { now, today: days[0]!, yesterday: days[1] }
}

const splitTheG = (me: Player): SplitTheGApi => ({
  async state() {
    const { now, today, yesterday } = dayNow()
    return split.view(today, yesterday, me.id, now)
  },
  async start() {
    const { now, today } = dayNow()
    return split.start(today, me.id, me.name, crypto.randomUUID(), Math.floor(Math.random() * 2 ** 32), now)
  },
  async finish(id, stopMs) {
    const { now } = dayNow()
    split.finish(days, me.id, id, stopMs, now)
    return this.state()
  },
})

const menu = () => ({
  async skipDay() {
    skipped += 86_400_000
  },
})

let round: crash.Round | undefined
/** When each bot bails out this round. */
let nerves: Record<string, number> = {}

function currentRound() {
  const now = Date.now()
  const before = round?.id
  round = crash.advance(round, now, Math.random)
  if (round.id !== before) {
    nerves = {}
    for (const bot of ['Bot Bob', 'Bot Zoe', 'Bot Max']) {
      nerves[bot] = 2000 + Math.random() * 12_000
      crash.placeBet(round, bot, bot, round.id, Math.random() < 0.5 ? 5 : 10, round.startAt - 1)
    }
  }
  for (const [bot, ms] of Object.entries(nerves)) {
    if (now >= round.startAt + ms) crash.cashOut(round, bot, round.id, now)
  }
  return round
}

const nulloCrash = (me: Player): CrashApi => ({
  async state() {
    return crash.view(currentRound(), me.id, Date.now())
  },
  async bet(roundId, amount) {
    crash.placeBet(currentRound(), me.id, me.name, roundId, amount, Date.now())
    return this.state()
  },
  async cashOut(roundId) {
    crash.cashOut(currentRound(), me.id, roundId, Date.now())
    return this.state()
  },
})

const drops = new Map<string, Drop>()

const plinko = (me: Player): PlinkoApi => ({
  async drop(id, bet) {
    const key = `${me.id} ${id}`
    const saved = drops.get(key) ?? plinkoDrop(bet, Math.random)
    drops.set(key, saved)
    return saved
  },
})

const spins = new Map<string, Spin>()

const blowTheShack = (me: Player): ShackApi => ({
  async spin(id, bet, buy) {
    const key = `${me.id} ${id}`
    const saved = spins.get(key) ?? spin(bet, Math.random, buy)
    spins.set(key, saved)
    return saved
  },
})

let marketDay: market.Day | undefined
let marketBefore: market.Day | undefined
/** When each bot opens or closes its next trade. */
const botMoves: Record<string, number> = { 'Bot Bob': 0, 'Bot Zoe': 0, 'Bot Max': 0 }

function marketNow() {
  const now = Date.now()
  const today = market.dayOf(now)
  if (marketDay && marketDay.day !== today) {
    market.settle(marketDay, now)
    marketBefore = marketDay
    marketDay = undefined
  }
  const day = (marketDay ??= { day: today, prices: market.drawPrices(Math.random), trades: [] })
  market.settle(day, now)
  for (const [bot, at] of Object.entries(botMoves)) {
    if (now < at || now % 60_000 > 49_000) continue
    botMoves[bot] = now + 4000 + Math.random() * 16_000
    const trade = day.trades.find((t) => t.playerId === bot && t.closedAt === undefined)
    if (trade) market.close(day, bot, trade.id, now)
    else market.open(day, bot, bot, Math.random() < 0.5 ? 'up' : 'down', Math.random() < 0.5 ? 20 : 50, now)
  }
  return { day, now }
}

const shackStreet = (me: Player): MarketApi => ({
  async state() {
    const { day, now } = marketNow()
    return market.view(day, marketBefore, me.id, now)
  },
  async open(side, amount) {
    const { day, now } = marketNow()
    market.open(day, me.id, me.name, side, amount, now)
    return this.state()
  },
  async close(id) {
    const { day, now } = marketNow()
    market.close(day, me.id, id, now)
    return this.state()
  },
})

const games: Record<string, (me: Player) => object> = {
  menu,
  'split-the-g': splitTheG,
  'nullo-crash': nulloCrash,
  plinko,
  'blow-the-shack': blowTheShack,
  'shack-street': shackStreet,
}

export async function handle(game: string, call: string, me: Player, args: unknown[]): Promise<unknown> {
  const api = Object.hasOwn(games, game) ? games[game]!(me) : {}
  if (!Object.hasOwn(api, call)) throw new Error('Unknown call')
  return (await (api as Record<string, (...args: unknown[]) => Promise<unknown>>)[call]!(...args)) ?? null
}
