// Server only: coins, the jackpot, big wins, and the weekly ranking.
import { betRecord, nextRecord, REACTIONS, shareOf, SHARES, type ClubState, type ClubWin, type PlayRecord, type Reaction } from './club'

export interface Account {
  id: string
  name: string
  coins: number
  /** Up or down this week, over every game. */
  week: number
  /** Only players who played this week are ranked. */
  played: boolean
  best?: SavedWin
  /** By the game's title. These never start over. */
  records?: Record<string, PlayRecord>
}
export interface SavedWin extends Omit<ClubWin, 'mine' | 'reactions'> {
  playerId: string
  reactions: { playerId: string; name: string; reaction: Reaction }[]
}
export interface Club {
  week: string
  accounts: Account[]
  /** In hundredths of a coin, so small bets count too. */
  pot: number
  jackpot?: { day: string; shares: { playerId: string; name: string; won: number }[] }
  wins: SavedWin[]
  lastWeek?: ClubState['lastWeek']
  nextId: number
}

/** The house adds this to every new pot. */
export const POT_START = 500
/** Share of every slot and Plinko bet that goes in the pot. */
export const POT_SHARE = 0.01

const dayOf = (now: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', dateStyle: 'short' }).format(now)
/** The Monday of this week in Toronto. */
export function weekOf(now: number) {
  const day = new Date(`${dayOf(now)}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7))
  return day.toISOString().slice(0, 10)
}

export const newClub = (now: number): Club => ({ week: weekOf(now), accounts: [], pot: POT_START * 100, wins: [], nextId: 1 })

const ranked = (club: Club) => club.accounts.filter((a) => a.played).sort((a, b) => b.week - a.week)

/** Call before anything else: starts a new week when it's time. */
export function roll(club: Club, now: number) {
  if (club.week !== weekOf(now)) {
    club.week = weekOf(now)
    const rows = ranked(club)
    const best = rows[0]
    const worst = rows.at(-1)
    club.lastWeek = { best: best && best.week > 0 ? best.name : undefined, worst: worst && worst.week < 0 ? worst.name : undefined }
    for (const account of club.accounts) Object.assign(account, { week: 0, played: false, best: undefined })
  }
}

function find(club: Club, playerId: string) {
  const account = club.accounts.find((a) => a.id === playerId)
  if (!account) throw new Error('Unknown player.')
  return account
}

/** Throws if they can't pay this. */
export function check(club: Club, playerId: string, cost: number) {
  const { coins } = find(club, playerId)
  if (coins < cost) throw new Error(`You need ${cost - coins} more coins.`)
}

function move(club: Club, playerId: string, coins: number) {
  const account = find(club, playerId)
  account.coins += coins
  account.week += coins
  account.played = true
}
export function take(club: Club, playerId: string, cost: number) {
  check(club, playerId, cost)
  move(club, playerId, -cost)
}
export const pay = (club: Club, playerId: string, won: number) => move(club, playerId, won)

/** Call once for every finished bet, lost ones too: keeps the personal bests and win streaks. */
export function recordBet(club: Club, playerId: string, game: string, bet: number, won: number, text?: string) {
  const records = (find(club, playerId).records ??= {})
  records[game] = betRecord(records[game], bet, won, text)
}
/** For games without bets. Only a personal best, no streak. */
export function recordScore(club: Club, playerId: string, game: string, score: number, text: string) {
  const records = (find(club, playerId).records ??= {})
  records[game] = nextRecord(records[game], score, text)
}

/** Tells everyone about a big win. */
export function announce(club: Club, playerId: string, game: string, text: string, won: number, now: number) {
  const account = find(club, playerId)
  const win: SavedWin = { id: club.nextId++, playerId, name: account.name, game, text, won, at: now, reactions: [] }
  club.wins = [win, ...club.wins].slice(0, 12)
  if (won > (account.best?.won ?? 0)) account.best = win
}

/** Every slot spin and Plinko drop adds a little to the pot. */
export function feedPot(club: Club, bet: number) {
  club.pot += Math.round(bet * POT_SHARE * 100)
}

/**
 * Shares out the pot of a day that is over, and pays it. `players` are the ids `closeDay` gives, best first. What isn't won
 * stays in, and if nobody poured the whole pot waits for the next day.
 */
export function sharePot(club: Club, day: string, players: string[], now: number) {
  const pot = Math.floor(club.pot / 100)
  const shares = players.slice(0, SHARES.length).map((playerId, i) => ({ playerId, name: find(club, playerId).name, won: shareOf(pot, i + 1) }))
  if (!shares.length) return
  // Last place first, so the winner ends up on top of the news
  for (const [i, { playerId, won }] of [...shares.entries()].reverse()) {
    pay(club, playerId, won)
    announce(club, playerId, 'Split the G', ['1st place', '2nd place', '3rd place'][i]!, won, now)
    club.pot -= won * 100
  }
  club.pot += POT_START * 100
  club.jackpot = { day, shares }
}

/** One reaction each. The same one again takes it back. */
export function react(club: Club, playerId: string, winId: number, reaction: Reaction) {
  if (!REACTIONS.includes(reaction)) throw new Error('Unknown reaction.')
  const win = club.wins.find((w) => w.id === winId)
  if (!win) return
  const before = win.reactions.find((r) => r.playerId === playerId)
  win.reactions = win.reactions.filter((r) => r !== before)
  if (before?.reaction !== reaction) win.reactions.push({ playerId, name: find(club, playerId).name, reaction })
}

/** What a player may see: only their own balance. */
export function view(club: Club, playerId: string, now: number): ClubState {
  const me = find(club, playerId)
  const show = ({ playerId: id, reactions, ...win }: SavedWin): ClubWin => ({
    ...win,
    mine: id === playerId,
    reactions: Object.fromEntries(
      REACTIONS.map((r) => [r, reactions.filter((x) => x.reaction === r).map((x) => (x.playerId === playerId ? 'You' : x.name))]),
    ) as Record<Reaction, string[]>,
  })
  return {
    serverNow: now,
    coins: me.coins,
    pot: Math.floor(club.pot / 100),
    jackpot: club.jackpot && {
      day: club.jackpot.day,
      shares: club.jackpot.shares.map(({ playerId: id, name, won }) => ({ name, won, mine: id === playerId })),
    },
    wins: club.wins.map(show),
    best: me.best && show(me.best),
    records: me.records ?? {},
    week: ranked(club).map((a) => ({ name: a.name, mine: a === me, profit: a.week })),
    lastWeek: club.lastWeek,
  }
}
