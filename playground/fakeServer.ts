import type { ClubApi } from '../games/shared/club'
import * as club from '../games/shared/clubServer'
import { costOf } from '../games/blow-the-shack/rules'
import type { ShackApi, Spin } from '../games/blow-the-shack/game'
import { spin } from '../games/blow-the-shack/server'
import type { CrashApi } from '../games/nullo-crash/game'
import { CHEERS } from '../games/nullo-crash/rules'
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

const START_COINS = 1000
const bank = club.newClub(Date.now())

/** Opens an account the first time, and starts a new week when it's time. */
function join(id: string, name: string, coins = START_COINS) {
  club.roll(bank, Date.now())
  if (!bank.accounts.some((a) => a.id === id)) bank.accounts.push({ id, name, coins, week: 0, played: false })
}
const BOTS = ['Bot Bob', 'Bot Zoe', 'Bot Max']
const POURERS = [...BOTS, 'Bot Lou', 'Bot Kim']
POURERS.forEach((bot) => join(bot, bot, 1_000_000))

/** Tells everyone when a win is at least `min` times the bet. */
function brag(id: string, game: string, bet: number, won: number, min: number, text = `${Number((won / bet).toFixed(1))}x`) {
  if (won >= bet * min) club.announce(bank, id, game, text, won, Date.now())
}

const theClub = (me: Player): ClubApi => ({
  async state() {
    // Pays yesterday's jackpot, whichever game people are in
    dayNow()
    return club.view(bank, me.id, Date.now())
  },
  async react(winId, reaction) {
    club.react(bank, me.id, winId, reaction)
    return this.state()
  },
})

// Split the G is once a day. "Skip to tomorrow" in the menu moves this clock ahead.
let skipped = 0
const days: split.Day[] = []

function dayNow() {
  const now = Date.now() + skipped
  const key = split.dayOf(now)
  if (days[0]?.key !== key) {
    const pours = POURERS.map((name) => {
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
  for (const day of days) {
    const players = split.closeDay(day, now)
    if (players) club.sharePot(bank, day.key, players, Date.now())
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
    const day = await this.state()
    const mine = day.board.find((entry) => entry.mine)
    if (mine) club.recordScore(bank, me.id, 'Split the G', mine.score, `${mine.score.toFixed(2)}%`)
    return day
  },
})

const menu = (me: Player) => ({
  /** Playground only: tops you back up. */
  async refill() {
    const account = bank.accounts.find((a) => a.id === me.id)!
    account.coins = Math.max(account.coins, START_COINS)
  },
  async skipDay() {
    skipped += 86_400_000
  },
})

let round: crash.Round | undefined
/** When each bot bails out this round. */
let nerves: Record<string, number> = {}

let botCheer = 0
const paidBets = new WeakSet<object>()
function payBets(from: crash.Round | undefined, now: number) {
  for (const bet of from ? crash.finished(from, now) : []) {
    if (paidBets.has(bet)) continue
    paidBets.add(bet)
    club.recordBet(bank, bet.playerId, 'Nullo Crash', bet.amount, bet.won ?? 0)
    if (bet.won === undefined) continue
    club.pay(bank, bet.playerId, bet.won)
    brag(bet.playerId, 'Nullo Crash', bet.amount, bet.won, 5)
  }
}

function currentRound() {
  const now = Date.now()
  const last = round
  const before = round?.id
  round = crash.advance(round, now, Math.random)
  payBets(last, now)
  if (round.id !== before) {
    nerves = {}
    for (const bot of BOTS) {
      nerves[bot] = 2000 + Math.random() * 12_000
      const amount = Math.random() < 0.5 ? 10 : 20
      crash.placeBet(round, bot, bot, round.id, amount, round.startAt - 1)
      club.take(bank, bot, amount)
    }
  }
  for (const [bot, ms] of Object.entries(nerves)) {
    if (now >= round.startAt + ms) crash.cashOut(round, bot, round.id, now)
  }
  if (now >= Math.max(botCheer, round.startAt)) {
    botCheer = now + 1500 + Math.random() * 5000
    const bot = BOTS[Math.floor(Math.random() * BOTS.length)]!
    crash.cheer(round, bot, bot, CHEERS[Math.floor(Math.random() * CHEERS.length)]!, now)
  }
  payBets(round, now)
  return round
}

const nulloCrash = (me: Player): CrashApi => ({
  async state() {
    return crash.view(currentRound(), me.id, Date.now())
  },
  async bet(roundId, amount, auto) {
    const now = currentRound()
    club.check(bank, me.id, amount)
    const before = now.bets.length
    crash.placeBet(now, me.id, me.name, roundId, amount, Date.now(), auto)
    if (now.bets.length > before) club.take(bank, me.id, amount)
    return this.state()
  },
  async cashOut(roundId) {
    crash.cashOut(currentRound(), me.id, roundId, Date.now())
    return this.state()
  },
  async cheer(emoji) {
    crash.cheer(currentRound(), me.id, me.name, emoji, Date.now())
  },
})

const drops = new Map<string, Drop>()

const plinko = (me: Player): PlinkoApi => ({
  async drop(id, bet) {
    const key = `${me.id} ${id}`
    const saved = drops.get(key)
    if (saved) return saved
    const fresh = plinkoDrop(bet, Math.random)
    club.take(bank, me.id, bet)
    club.pay(bank, me.id, fresh.won)
    club.recordBet(bank, me.id, 'Plinko', bet, fresh.won)
    brag(me.id, 'Plinko', bet, fresh.won, 6)
    club.feedPot(bank, bet)
    drops.set(key, fresh)
    return fresh
  },
})

const spins = new Map<string, Spin>()

const blowTheShack = (me: Player): ShackApi => ({
  async spin(id, bet, buy) {
    const key = `${me.id} ${id}`
    const saved = spins.get(key)
    if (saved) return saved
    const fresh = spin(bet, Math.random, buy)
    const cost = costOf(bet, buy)
    club.take(bank, me.id, cost)
    club.pay(bank, me.id, fresh.won)
    club.recordBet(bank, me.id, 'Blow the Shack', cost, fresh.won)
    brag(me.id, 'Blow the Shack', bet, fresh.won, buy ? 40 : 10)
    club.feedPot(bank, cost)
    spins.set(key, fresh)
    return fresh
  },
})

function payTrades(trades: market.SavedTrade[]) {
  for (const { playerId, amount, won } of trades) {
    club.pay(bank, playerId, won!)
    const text = `+${Math.round((won! / amount - 1) * 100)}%`
    club.recordBet(bank, playerId, 'Shack Street', amount, won!, text)
    brag(playerId, 'Shack Street', amount, won!, 1.5, text)
  }
}

let marketDay: market.Day | undefined
let marketBefore: market.Day | undefined
/** When each bot opens or closes its next trade. */
const botMoves: Record<string, number> = { 'Bot Bob': 0, 'Bot Zoe': 0, 'Bot Max': 0 }

function marketNow() {
  const now = Date.now()
  const today = market.dayOf(now)
  if (marketDay && marketDay.day !== today) {
    payTrades(market.settle(marketDay, now))
    marketBefore = marketDay
    marketDay = undefined
  }
  const day = (marketDay ??= { day: today, prices: market.drawPrices(Math.random), trades: [] })
  payTrades(market.settle(day, now))
  for (const [bot, at] of Object.entries(botMoves)) {
    if (now < at || now % 60_000 > 49_000) continue
    botMoves[bot] = now + 4000 + Math.random() * 16_000
    const trade = day.trades.find((t) => t.playerId === bot && t.closedAt === undefined)
    if (trade) payTrades([market.close(day, bot, trade.id, now)])
    else {
      const amount = Math.random() < 0.5 ? 20 : 50
      market.open(day, bot, bot, Math.random() < 0.5 ? 'up' : 'down', amount, now)
      club.take(bank, bot, amount)
    }
  }
  return { day, now }
}

const shackStreet = (me: Player): MarketApi => ({
  async state() {
    const { day, now } = marketNow()
    return market.view(day, marketBefore, me.id, now)
  },
  async open(side, amount, target) {
    const { day, now } = marketNow()
    club.check(bank, me.id, amount)
    market.open(day, me.id, me.name, side, amount, now, target)
    club.take(bank, me.id, amount)
    return this.state()
  },
  async close(id) {
    const { day, now } = marketNow()
    payTrades([market.close(day, me.id, id, now)])
    return this.state()
  },
})

const games: Record<string, (me: Player) => object> = {
  menu,
  club: theClub,
  'split-the-g': splitTheG,
  'nullo-crash': nulloCrash,
  plinko,
  'blow-the-shack': blowTheShack,
  'shack-street': shackStreet,
}

export async function handle(game: string, call: string, me: Player, args: unknown[]): Promise<unknown> {
  join(me.id, me.name)
  const api = Object.hasOwn(games, game) ? games[game]!(me) : {}
  if (!Object.hasOwn(api, call)) throw new Error('Unknown call')
  return (await (api as Record<string, (...args: unknown[]) => Promise<unknown>>)[call]!(...args)) ?? null
}
