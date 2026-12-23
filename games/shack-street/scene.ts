import type { Trade } from './game'
import { SHORT_LIMIT, TICKS } from './rules'

type C = CanvasRenderingContext2D

export interface MarketView {
  prices: number[]
  /** The tip of the line, sliding between prices. */
  tick: number
  price: number
  trades: Trade[]
  /** My open trade. */
  mine?: Trade
  /** Its return so far, such as +12%. */
  roi: string
  time: number
}

function text(c: C, words: string, x: number, y: number, size: number, color = '#fff', align: CanvasTextAlign = 'center') {
  c.font = `${size}px tusker-7600, Impact, sans-serif`
  c.textAlign = align
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.lineWidth = size * 0.3
  c.strokeStyle = '#000'
  c.strokeText(words, x, y)
  c.fillStyle = color
  c.fillText(words, x, y)
}

function face(c: C, x: number, y: number, r: number, mood: number, time: number) {
  c.save()
  c.translate(x, y)
  c.rotate(-mood * 0.35)
  c.fillStyle = mood > 0.15 ? '#5fd0b4' : mood < -0.15 ? '#ff6161' : '#ffe927'
  c.strokeStyle = '#000'
  c.lineWidth = 3
  c.beginPath()
  c.arc(0, 0, r, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  c.fillStyle = '#000'
  const wide = Math.abs(mood) > 0.6 ? 1.6 : 1
  for (const side of [-1, 1]) {
    c.beginPath()
    c.ellipse(side * r * 0.35, -r * 0.2, r * 0.1 * wide, r * 0.16 * wide, 0, 0, Math.PI * 2)
    c.fill()
  }
  c.beginPath()
  if (Math.abs(mood) > 0.6) c.ellipse(0, r * 0.38, r * 0.28, r * (0.2 + 0.06 * Math.sin(time / 60)), 0, 0, Math.PI * 2)
  else {
    c.moveTo(-r * 0.4, r * 0.32)
    c.quadraticCurveTo(0, r * (0.32 + mood * 1.4 + 0.1), r * 0.4, r * 0.32)
  }
  if (Math.abs(mood) > 0.6) c.fill()
  else c.stroke()
  c.restore()
}

export function createScene() {
  let low = 80
  let high = 125
  let city: HTMLCanvasElement | undefined

  /** The skyline never moves, so it's drawn once per size. */
  function backdrop(w: number, h: number, ratio: number) {
    const width = Math.round(w * ratio)
    const height = Math.round(h * ratio)
    if (city?.width === width && city.height === height) return city
    city = document.createElement('canvas')
    city.width = width
    city.height = height
    const c = city.getContext('2d')!
    c.scale(ratio, ratio)
    const sky = c.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#12082f')
    sky.addColorStop(0.6, '#3b1a6b')
    sky.addColorStop(1, '#c2437f')
    c.fillStyle = sky
    c.fillRect(0, 0, w, h)
    for (const [layer, color, light] of [[0, '#2b1457', '#ffffff18'], [1, '#170a38', '#ffe92755']] as const) {
      let x = -10
      for (let i = 0; x < w; i++) {
        const wide = 30 + ((i * 37 + layer * 13) % 28)
        const tall = h * (0.2 + ((i * 53 + layer * 29) % 30) / 100) * (layer ? 0.75 : 1.15)
        c.fillStyle = color
        c.fillRect(x, h - tall, wide, tall)
        c.fillStyle = light
        for (let wx = x + 6; wx < x + wide - 6; wx += 9) {
          for (let wy = h - tall + 8; wy < h - 6; wy += 13) if ((Math.round(wx * 7 + wy * 3) + i) % 5 < 2) c.fillRect(wx, wy, 4, 6)
        }
        x += wide + 3
      }
    }
    return city
  }

  function draw(c: C, w: number, h: number, ratio: number, dt: number, view: MarketView) {
    const { prices, tick, price, trades, mine, roi, time } = view
    c.drawImage(backdrop(w, h, ratio), 0, 0, w, h)
    if (!prices.length) return

    // Log scale: doubling looks as big as halving
    const ease = 1 - Math.exp(-dt / 220)
    const seen = [...prices, price]
    low += (Math.min(...seen, 88) * 0.93 - low) * ease
    high += (Math.max(...seen, 114) * 1.07 - high) * ease
    const top = 118
    const bottom = h - 40
    const span = Math.max(36, Math.min(TICKS, tick * 1.12 + 6))
    const xOf = (at: number) => 10 + (at / span) * (w - 50)
    const yOf = (p: number) => bottom - (Math.log(p / low) / Math.log(high / low)) * (bottom - top)

    c.font = '700 11px sans-serif'
    c.textAlign = 'right'
    c.textBaseline = 'bottom'
    const steps = [5, 10, 20, 35, 50, 70, 100, 140, 200, 300, 450, 700, 1000, 1500, 2500]
    for (const step of steps) {
      if (step < low || step > high) continue
      c.fillStyle = '#ffffff28'
      c.fillRect(0, yOf(step), w, 1)
      c.fillStyle = '#ffffffb0'
      c.fillText(String(step), w - 6, yOf(step) - 2)
    }

    // Green only for a real profit, after the fee
    const color = !mine ? '#ffe927' : roi.startsWith('+') ? '#5fd0b4' : '#ff6161'
    const line = () => {
      c.beginPath()
      prices.forEach((p, i) => c.lineTo(xOf(i), yOf(p)))
      c.lineTo(xOf(tick), yOf(price))
    }
    line()
    c.lineTo(xOf(tick), h)
    c.lineTo(xOf(0), h)
    c.closePath()
    c.globalAlpha = 0.28
    c.fillStyle = color
    c.fill()
    c.globalAlpha = 1
    c.lineJoin = c.lineCap = 'round'
    for (const [width, stroke, alpha] of [[16, color, 0.25], [9, '#000', 1], [5, color, 1]] as const) {
      line()
      c.globalAlpha = alpha
      c.lineWidth = width
      c.strokeStyle = stroke
      c.stroke()
    }
    c.globalAlpha = 1

    if (mine) {
      const guide = (at: number, stroke: string, words: string, side: number) => {
        // Kept on screen when the price has run far away
        const y = Math.max(top - 8, Math.min(bottom + 8, yOf(at)))
        c.setLineDash([7, 6])
        c.lineWidth = 2.5
        c.strokeStyle = stroke
        c.beginPath()
        c.moveTo(0, y)
        c.lineTo(w, y)
        c.stroke()
        c.setLineDash([])
        text(c, words, 26, y + side * 13, 13, stroke, 'left')
      }
      const up = mine.side === 'up'
      guide(mine.price, '#fff', up ? 'You bought: go up!' : 'You shorted: go down!', price >= mine.price ? 1 : -1)
      const limit = mine.price * SHORT_LIMIT
      if (!up && limit < high * 1.15) guide(limit, '#ff6161', 'Your short ends here', -1)
    }

    // Who bet which way, and where they got out
    for (const trade of trades) {
      for (const [at, value] of [[trade.openedAt, trade.price], [trade.closedAt, trade.closedPrice]] as const) {
        if (at === undefined || value === undefined) continue
        const x = xOf(at)
        const y = yOf(value)
        const out = at === trade.closedAt && value === trade.closedPrice
        c.strokeStyle = '#000'
        c.lineWidth = 2.5
        c.fillStyle = trade.side === 'up' ? '#5fd0b4' : '#ff6161'
        const way = trade.side === 'up' ? 1 : -1
        c.beginPath()
        if (out) c.arc(x, y, 5, 0, Math.PI * 2)
        else {
          c.moveTo(x, y + way * 7)
          c.lineTo(x - 7, y + way * 19)
          c.lineTo(x + 7, y + way * 19)
          c.closePath()
        }
        c.fill()
        c.stroke()
        // Names only for a moment, or they'd cover the line
        if (tick - at > 8 || at === TICKS) continue
        const words = `${trade.mine ? 'You' : trade.name} ${out ? 'out' : trade.side === 'up' ? 'bought' : 'shorted'}`
        text(c, words, Math.max(46, Math.min(x, w - 60)), y + way * 30, 13, trade.mine ? '#ffe927' : '#fff')
      }
    }

    const before = prices[Math.max(0, prices.length - 5)]!
    const mood = Math.max(-1, Math.min(1, Math.log(price / before) * 4))
    const x = xOf(tick)
    const y = yOf(price)
    const ring = (time % 900) / 900
    c.globalAlpha = 1 - ring
    c.strokeStyle = color
    c.lineWidth = 4
    c.beginPath()
    c.arc(x, y, 15 + ring * 26, 0, Math.PI * 2)
    c.stroke()
    c.globalAlpha = 1
    face(c, x, y, 16, mood, time)
    if (mine) text(c, roi, Math.min(x, w - 40), y - 36, 26, color)
  }
  return { draw }
}
