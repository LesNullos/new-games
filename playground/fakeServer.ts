import type { DerbyApi, DerbyState, Runner } from '../games/bongaroo-derby/game'
import { RACE_MS } from '../games/bongaroo-derby/rules'
import { drawOrder } from '../games/bongaroo-derby/server'
import type { CrashApi } from '../games/nullo-crash/game'
import * as crash from '../games/nullo-crash/server'
import type { Drop, PlinkoApi } from '../games/plinko/game'
import { drop as plinkoDrop } from '../games/plinko/server'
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

// A race every minute or so instead of every night. These runners are made up.
const runners: Runner[] = [
  ['Turbo', 9, '#ff9cdd'],
  ['Moose', 7, '#70acfe'],
  ['Biscuit', 6, '#ffe927'],
  ['Rocket', 5, '#ffa24b'],
  ['Noodle', 4, '#c891f3'],
  ['Pickle', 3, '#ffffff'],
  ['Tank', 2, '#ff6161'],
  ['Snail', 1, '#ffc233'],
].map(([name, strength, color]) => ({ id: String(name), name, strength, color }) as Runner)

let night: Omit<DerbyState, 'serverNow' | 'bets'> | undefined
let bets: { playerId: string; player: string; runnerId: string; amount: number }[] = []

function tonight(me: Player): DerbyState {
  const serverNow = Date.now()
  if (!night || serverNow > night.raceAt + RACE_MS + 8000) {
    const lockAt = serverNow + 15_000
    night = { lockAt, raceAt: lockAt + 5000, runners }
    bets = [{ playerId: 'bot', player: 'Bot Bob', runnerId: 'Moose', amount: 10 }]
  }
  if (serverNow >= night.lockAt) {
    night.race ??= { seed: Math.floor(Math.random() * 2 ** 32), order: drawOrder(runners, Math.random) }
  }
  return { ...night, serverNow, bets: bets.map(({ playerId, ...bet }) => ({ ...bet, mine: playerId === me.id })) }
}

const bongarooDerby = (me: Player): DerbyApi => ({
  async state() {
    return tonight(me)
  },
  async bet(runnerId, amount) {
    const state = tonight(me)
    if (state.race) throw new Error('Too late, bets are closed.')
    if (state.bets.some((b) => b.mine)) throw new Error('You already have a bet.')
    bets.push({ playerId: me.id, player: me.name, runnerId, amount })
    return tonight(me)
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

const games: Record<string, (me: Player) => object> = {
  menu,
  'split-the-g': splitTheG,
  'nullo-crash': nulloCrash,
  'bongaroo-derby': bongarooDerby,
  plinko,
}

export async function handle(game: string, call: string, me: Player, args: unknown[]): Promise<unknown> {
  const api = Object.hasOwn(games, game) ? games[game]!(me) : {}
  if (!Object.hasOwn(api, call)) throw new Error('Unknown call')
  return (await (api as Record<string, (...args: unknown[]) => Promise<unknown>>)[call]!(...args)) ?? null
}
