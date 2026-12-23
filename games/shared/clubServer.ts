// Server only: coins, the jackpot, big wins, and the weekly ranking.
import { betRecord, nextRecord, POT_ODDS, REACTIONS, type ClubState, type ClubWin, type PlayRecord, type Reaction } from './club'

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
  jackpot?: { id: number; playerId: string; name: string; won: number }
  wins: SavedWin[]
  lastWeek?: ClubState['lastWeek']
  nextId: number
}

/** The house starts every pot with this. */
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

/** Feeds the pot with a bet, and maybe wins it. Returns the coins won, already paid. */
export function playPot(club: Club, playerId: string, game: string, bet: number, random: () => number, now: number): number {
  club.pot += Math.round(bet * POT_SHARE * 100)
  if (random() >= bet / POT_ODDS) return 0
  const won = Math.floor(club.pot / 100)
  club.pot = POT_START * 100
  pay(club, playerId, won)
  announce(club, playerId, game, 'jackpot', won, now)
  club.jackpot = { id: club.nextId++, playerId, name: find(club, playerId).name, won }
  return won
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
    jackpot: club.jackpot && { id: club.jackpot.id, name: club.jackpot.name, won: club.jackpot.won, mine: club.jackpot.playerId === playerId },
    wins: club.wins.map(show),
    best: me.best && show(me.best),
    records: me.records ?? {},
    week: ranked(club).map((a) => ({ name: a.name, mine: a === me, profit: a.week })),
    lastWeek: club.lastWeek,
  }
}
