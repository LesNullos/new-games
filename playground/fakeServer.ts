import { judge } from '../games/split-the-g/sim'
import type { SplitTheGApi } from '../games/split-the-g/game'

// Pretends to be the site's server. Unlimited tries, nothing is saved, no coins.
const wait = () => new Promise((done) => setTimeout(done, 200))
const seeds = new Map<string, number>()

export const fakeSplitTheG: SplitTheGApi = {
  async start() {
    await wait()
    const id = String(seeds.size + 1)
    const seed = Math.floor(Math.random() * 2 ** 32)
    seeds.set(id, seed)
    return { id, seed }
  },
  async finish(id, stopMs) {
    await wait()
    const seed = seeds.get(id)
    if (seed === undefined) throw new Error('Unknown pour')
    return { ...judge(seed, stopMs), canRetry: true }
  },
}
