import { inject, reactive, type InjectionKey } from 'vue'

// What the games share: coins, the jackpot, friends' wins and the weekly ranking. Games also work without it.

export const REACTIONS = ['🔥', '💀'] as const
export type Reaction = (typeof REACTIONS)[number]

/** Split the G shares out the jackpot every midnight: this much for the closest pour, the second and the third. */
export const SHARES = [0.5, 0.3, 0.2]
/** Coins for a place, from 1. Whatever isn't won stays in for the next day. */
export const shareOf = (pot: number, place: number) => Math.floor(pot * (SHARES[place - 1] ?? 0) + 1e-9)

export interface ClubWin {
  id: number
  name: string
  mine: boolean
  game: string
  /** Such as 12x or +60%. */
  text: string
  won: number
  at: number
  /** Names of who reacted. */
  reactions: Record<Reaction, string[]>
}

/** How a player has done in one game, since the start. */
export interface PlayRecord {
  /** The highest score, and how to show it, such as 12x. 0 until the first win. */
  best: number
  text: string
  /** Wins in a row now, and the most ever. */
  streak: number
  bestStreak: number
}

/** `won` is whether it was a win, a loss, or neither. Losses never set a record. */
export function nextRecord(before: PlayRecord | undefined, score: number, text: string, won?: boolean): PlayRecord {
  const { best, text: bestText, streak, bestStreak } = before ?? { best: 0, text: '', streak: 0, bestStreak: 0 }
  const now = won === undefined ? streak : won ? streak + 1 : 0
  const higher = won !== false && score > best
  return { best: higher ? score : best, text: higher ? text : bestText, streak: now, bestStreak: Math.max(bestStreak, now) }
}

/** After a bet: only coming out ahead is a win, and getting the bet back changes nothing. */
export const betRecord = (before: PlayRecord | undefined, bet: number, won: number, text = `${Number((won / bet).toFixed(2))}x`) =>
  won === bet ? nextRecord(before, 0, '') : nextRecord(before, won / bet, text, won > bet)

export interface ClubState {
  serverNow: number
  coins: number
  /** Whole coins in the jackpot right now. */
  pot: number
  /** The last time it was shared out, closest pour first. */
  jackpot?: { day: string; shares: { name: string; mine: boolean; won: number }[] }
  /** Big wins, newest first. */
  wins: ClubWin[]
  /** My biggest this week. */
  best?: ClubWin
  /** Mine, by the game's title. */
  records: Record<string, PlayRecord>
  /** Up or down since Monday, best first. */
  week: { name: string; mine: boolean; profit: number }[]
  lastWeek?: { best?: string; worst?: string }
}

/** What the club needs from the server. Throw an Error with a readable message to refuse. */
export interface ClubApi {
  state(): Promise<ClubState>
  react(winId: number, reaction: Reaction): Promise<ClubState>
}

const POLL_MS = 3000

export function createClub(api: ClubApi) {
  let changes = 0
  let watchers = 0
  let timer = 0

  async function load(call: () => Promise<ClubState>) {
    const before = changes
    const state = await call()
    if (club.data && state.serverNow < club.data.serverNow) return
    club.data = state
    // While something is still spinning, the server already knows how it ends: don't give it away.
    if (!club.pending && before === changes) {
      club.coins = state.coins
      club.records = state.records
    }
  }
  const refresh = () => load(() => api.state()).catch(() => {})
  const poll = () => void (document.hidden || refresh())

  const club = reactive({
    data: undefined as ClubState | undefined,
    /** The balance to show. */
    coins: 0,
    /** My records, without what isn't revealed yet. */
    records: {} as Record<string, PlayRecord>,
    /** Plays that aren't revealed yet. */
    pending: 0,
    refresh,
    react: (winId: number, reaction: Reaction) => load(() => api.react(winId, reaction)),
    /** Why this can't be paid, or nothing if it can. The server has the last word. */
    refuse: (cost: number) => (club.data && club.coins < cost ? `You need ${cost - club.coins} more coins.${club.coins >= 10 ? ' Try a smaller bet.' : ''}` : ''),
    /**
     * For games that know the result before they show it: coins move when you say so. Always end with
     * `done`, or `leave` if the page closes before the result was shown.
     */
    play(game: string, cost: number) {
      let open = true
      let gained = 0
      club.coins -= cost
      club.pending++
      changes++
      const leave = () => {
        if (!open) return
        open = false
        club.pending--
        changes++
        void refresh()
      }
      return {
        win(coins: number) {
          if (!open) return
          club.coins += coins
          gained += coins
        },
        done() {
          if (open) club.records[game] = betRecord(club.records[game], cost, gained)
          leave()
        },
        leave,
        cancel() {
          if (open) club.coins += cost
          leave()
        },
      }
    },
    /** Keeps the news coming until you call what it returns. */
    watch() {
      if (!watchers++) {
        poll()
        timer = window.setInterval(poll, POLL_MS)
        document.addEventListener('visibilitychange', poll)
      }
      return () => {
        if (--watchers) return
        clearInterval(timer)
        document.removeEventListener('visibilitychange', poll)
      }
    },
  })
  return club
}

export type Club = ReturnType<typeof createClub>
export type Ticket = ReturnType<Club['play']>
/** `app.provide(CLUB, createClub(api))` turns it on for every game. */
export const CLUB: InjectionKey<Club> = Symbol('club')
export const useClub = () => inject(CLUB, undefined)
