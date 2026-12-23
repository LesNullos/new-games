// Server only. The page must never import this file.
import type { Runner } from './game'

const ZONE = 'America/Toronto'

/** Finishing order, winner first. Each runner wins exactly as often as the odds say. */
export function drawOrder(runners: Runner[], random: () => number): string[] {
  const left = [...runners]
  const order: string[] = []
  while (left.length) {
    let pick = random() * left.reduce((sum, r) => sum + r.strength, 0)
    let index = left.findIndex((r) => (pick -= r.strength) < 0)
    if (index < 0) index = left.length - 1
    order.push(left.splice(index, 1)[0]!.id)
  }
  return order
}

function torontoParts(ms: number) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(ms)
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value)
  return { y: get('year'), m: get('month') - 1, d: get('day'), h: get('hour'), min: get('minute'), s: get('second') }
}

/** The next 9 pm in Toronto after `now`, summer or winter time. */
export function nextLockAt(now: number): number {
  const today = torontoParts(now)
  for (let day = 0; ; day++) {
    const wall = Date.UTC(today.y, today.m, today.d + day, 21)
    // 9 pm in Toronto is 1 or 2 am UTC the next day.
    for (const offset of [4, 5]) {
      const at = wall + offset * 3_600_000
      if (torontoParts(at).h === 21 && at > now) return at
    }
  }
}
