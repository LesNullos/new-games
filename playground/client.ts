import type { Player } from './fakeServer'

// Each tab is its own player, so two tabs or two phones can play together.
const saved = sessionStorage.getItem('player')
export const me: Player = saved
  ? JSON.parse(saved)
  : { id: `guest-${Math.random().toString(36).slice(2)}`, name: `Guest ${Math.floor(Math.random() * 90) + 10}` }
sessionStorage.setItem('player', JSON.stringify(me))

/** An `api` for a game's page that sends every call to the shared fake server. */
export function connect<Api extends object>(game: string): Api {
  return new Proxy({} as Api, {
    get: (_, call) =>
      typeof call === 'string' && !call.startsWith('__')
        ? async (...args: unknown[]) => {
            const answer = await fetch('/fake', { method: 'POST', body: JSON.stringify({ game, call, me, args }) }).catch(() => {
              throw new Error('No connection')
            })
            const body = await answer.json()
            if (!answer.ok) throw new Error(body.error)
            return body
          }
        : undefined,
  })
}
