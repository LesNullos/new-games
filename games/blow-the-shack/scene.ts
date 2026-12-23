import { picture, type Picture } from './art'
import { FLOORS, isFeature, worth, type FeatureKind, type Prize, type SymbolId, type Win } from './rules'

type C = CanvasRenderingContext2D
const wrap = (value: number, size: number) => ((value % size) + size) % size
const clamp = (n: number) => Math.max(0, Math.min(1, n))

export const FEATURE_NAMES: Record<FeatureKind, string> = {
  free: 'Free spins',
  touchUp: 'Fresh paint',
  home: 'Big reno',
  mansions: 'All brick',
}

/** The big number and the line under it, on top of every bonus. */
export interface Hud {
  total: number
  text: string
}

export interface ReelsView {
  rows: number
  /** How far each reel has turned, in symbols. */
  turned: number[]
  symbolAt(reel: number, index: number): SymbolId
  spinning: boolean[]
  /** Milliseconds since each reel stopped. */
  landedFor: number[]
  /** The reel everyone is holding their breath for. */
  tense: number
  wins: Win[]
  /** The symbol that just started a bonus. */
  hot?: SymbolId
  /** The frame on every spot, and milliseconds since it was built. */
  frames?: number[]
  builtFor: number[]
  /** Hats the builder pig is throwing, and how far along they are, from 0 to 1. */
  thrown: number[]
  throwing: number
  sign: string
  hud?: Hud
}

export interface HousesView {
  levels: number[]
  /** What each opened house gave, and milliseconds since. */
  opened: Map<number, { text: string; for: number }>
}

function sky(c: C, w: number, h: number, time: number, wind: number) {
  const dusk = c.createLinearGradient(0, 0, 0, h)
  dusk.addColorStop(0, '#0d1b46')
  dusk.addColorStop(0.5, '#3a4fa0')
  dusk.addColorStop(0.8, '#ff9c7a')
  dusk.addColorStop(1, '#ffd08a')
  c.fillStyle = dusk
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#fff'
  for (let i = 0; i < 24; i++) {
    c.globalAlpha = 0.35 + 0.35 * Math.sin(time / 500 + i * 2.1)
    c.fillRect((i * 79 + 11) % w, (i * 41 + 5) % (h * 0.45), 2, 2)
  }
  c.globalAlpha = 1
  c.fillStyle = '#fff4c7'
  c.beginPath()
  c.arc(w * 0.16, 74, 20, 0, Math.PI * 2)
  c.fill()
  for (const [height, color, shift] of [[0.2, '#2b5f6e', 0], [0.12, '#1f4a45', 90]] as const) {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, h)
    for (let x = 0; x <= w + 12; x += 12) c.lineTo(x, h * (1 - height) - Math.sin((x + shift) / 58) * 14)
    c.lineTo(w, h)
    c.fill()
  }
  // Leaves on the wind
  for (let i = 0; i < 12; i++) {
    const x = wrap(i * 97 + time * (0.02 + wind * 0.5), w + 40) - 20
    const y = 30 + wrap(i * 67, h - 60) + Math.sin(time / 300 + i) * 12
    c.save()
    c.translate(x, y)
    c.rotate(time / 260 + i)
    c.fillStyle = i % 2 ? '#ffa24b' : '#ffe08a'
    c.beginPath()
    c.ellipse(0, 0, 6, 3, 0, 0, Math.PI * 2)
    c.fill()
    c.restore()
  }
}

function label(c: C, text: string, x: number, y: number, size: number, color = '#fff') {
  c.font = `${size}px tusker-7600, Impact, sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.lineWidth = size * 0.28
  c.strokeStyle = '#000'
  c.strokeText(text, x, y)
  c.fillStyle = color
  c.fillText(text, x, y)
}

function drawHud(c: C, w: number, { total, text }: Hud) {
  label(c, String(total), w / 2, 36, 44, '#ffe927')
  label(c, text, w / 2, 72, 18)
}

const FRAMES = ['', '#ffd23f', '#b9743a', '#f0503a']

function drawFrame(c: C, x: number, y: number, cell: number, level: number, builtFor: number) {
  const grow = Math.max(0, 1 - builtFor / 350)
  const edge = cell * (0.1 + grow * 0.12)
  c.lineWidth = edge
  c.strokeStyle = '#000'
  c.strokeRect(x + edge / 2, y + edge / 2, cell - edge, cell - edge)
  c.lineWidth = edge - 3
  c.strokeStyle = grow > 0.6 ? '#fff' : FRAMES[level]!
  c.strokeRect(x + edge / 2, y + edge / 2, cell - edge, cell - edge)
}

export function drawReels(c: C, w: number, h: number, ratio: number, time: number, view: ReelsView) {
  const { rows, turned, symbolAt, spinning, landedFor, tense, wins, hot, frames, builtFor, thrown, throwing, sign } = view
  const busy = spinning.some(Boolean)
  sky(c, w, h, time, busy ? 1 : 0)
  const cell = Math.min((w - 34) / 5, (h - (view.hud ? 164 : 138)) / rows, 132)
  const width = cell * 5
  const height = cell * rows
  const left = (w - width) / 2
  const top = Math.min(h - height - 26, (h - height) / 2 + (view.hud ? 60 : 42))
  c.strokeStyle = '#000'
  c.lineJoin = c.lineCap = 'round'

  // The wolf peeks over the roof, and leans in when it gets tense. The builder pig takes his place to throw hats.
  const peek = tense >= 0 || hot ? 1 : 0.55
  const size = 92
  const perch = w * (view.hud ? 0.76 : 0.5)
  const peeker = thrown.length ? 'builder' : 'wolf'
  c.drawImage(
    picture(peeker, size * ratio),
    perch - size / 2 + (tense >= 0 ? Math.sin(time / 40) * 2 : 0),
    top - 52 - size * (thrown.length ? 0.95 : peek * 0.72) + Math.sin(time / 500) * 3,
    size,
    size,
  )

  // Shack: roof, sign and walls
  c.lineWidth = 4
  c.fillStyle = '#a3492c'
  c.beginPath()
  c.moveTo(left - 15, top - 8)
  c.lineTo(left + 26, top - 54)
  c.lineTo(left + width - 26, top - 54)
  c.lineTo(left + width + 15, top - 8)
  c.closePath()
  c.fill()
  c.stroke()
  c.fillStyle = '#8a5128'
  c.beginPath()
  c.roundRect(left - 11, top - 10, width + 22, height + 22, 12)
  c.fill()
  c.stroke()
  c.fillStyle = '#2a1408'
  c.beginPath()
  c.roundRect(left + width * 0.17, top - 47, width * 0.66, 34, 9)
  c.fill()
  c.stroke()
  label(c, sign, w / 2, top - 29, Math.min(24, (width * 1.05) / Math.max(8, sign.length)), '#ffe927')
  const bulbs = 14
  for (let i = 0; i < bulbs; i++) {
    const on = wins.length || tense >= 0 ? Math.floor(time / 90 + i) % 2 === 0 : Math.floor(time / 160) % 4 === i % 4
    for (const y of [top - 5, top + height + 6]) {
      c.fillStyle = on ? '#ffe927' : '#c07a3e'
      c.beginPath()
      c.arc(left + ((i + 0.5) / bulbs) * width, y, 2.8, 0, Math.PI * 2)
      c.fill()
    }
  }

  c.save()
  c.beginPath()
  c.roundRect(left, top, width, height, 8)
  c.clip()
  const paper = c.createLinearGradient(0, top, 0, top + height)
  paper.addColorStop(0, '#e6cf9f')
  paper.addColorStop(0.2, '#fff8e3')
  paper.addColorStop(0.8, '#fff8e3')
  paper.addColorStop(1, '#e6cf9f')
  c.fillStyle = paper
  c.fillRect(left, top, width, height)

  for (let reel = 0; reel < 5; reel++) {
    const x = left + reel * cell
    if (tense === reel) {
      c.fillStyle = `rgba(255,61,110,${0.3 + Math.sin(time / 70) * 0.18})`
      c.fillRect(x, top, cell, height)
    }
    const bump = spinning[reel] ? 0 : Math.sin(Math.min(1, landedFor[reel]! / 180) * Math.PI) * cell * 0.09
    const at = turned[reel]!
    for (let index = Math.floor(at) - rows; index <= Math.floor(at) + 1; index++) {
      const row = at - index
      if (row <= -1 || row >= rows) continue
      const symbol = symbolAt(reel, index)
      const y = top + row * cell + bump
      const winning = !busy && wins.some((win) => reel < win.count && (symbol === win.symbol || symbol === 'wild'))
      const special = !spinning[reel] && (symbol === hot || (symbol === 'hat' && (hot === undefined || !!frames)))
      let drawn = cell * (frames ? 0.8 : 0.9)
      if (winning || (symbol === hot && !busy)) {
        c.fillStyle = winning ? '#ffe927' : '#ff9db8'
        c.fillRect(x + 1, y + 1, cell - 2, cell - 2)
        drawn *= 1 + Math.sin(time / 110) * 0.07
      }
      c.globalAlpha = !busy && (wins.length || hot) && !winning && !special ? 0.32 : 1
      const stretch = spinning[reel] && at % 1 !== 0 ? 1.12 : 1
      c.drawImage(picture(symbol, cell * 0.9 * ratio), x + (cell - drawn) / 2, y + (cell - drawn * stretch) / 2, drawn, drawn * stretch)
      c.globalAlpha = 1
    }
    if (reel) {
      c.fillStyle = 'rgba(80,40,10,.35)'
      c.fillRect(x - 1, top, 2, height)
    }
  }
  frames?.forEach((level, spot) => {
    if (level) drawFrame(c, left + (spot % 5) * cell, top + Math.floor(spot / 5) * cell, cell, level, builtFor[spot]!)
  })
  c.restore()
  c.lineWidth = 4
  c.strokeStyle = '#000'
  c.beginPath()
  c.roundRect(left, top, width, height, 8)
  c.stroke()

  thrown.forEach((spot, i) => {
    const t = clamp(throwing * 1.6 - i * 0.12)
    if (!t) return
    const x = perch + (left + ((spot % 5) + 0.5) * cell - perch) * t
    const y = top - 80 + (top + (Math.floor(spot / 5) + 0.5) * cell - top + 80) * t - Math.sin(t * Math.PI) * 60
    c.save()
    c.translate(x, y)
    c.rotate((1 - t) * 9)
    c.drawImage(picture('hat', cell * 0.9 * ratio), -cell * 0.45, -cell * 0.45, cell * 0.9, cell * 0.9)
    c.restore()
  })
  if (view.hud) drawHud(c, w, view.hud)
}

export function prizeText(prize: Prize | FeatureKind, bet: number) {
  if (typeof prize === 'number') return String(prize * bet)
  return isFeature(prize) ? FEATURE_NAMES[prize] : `${prize} ${worth(prize) * bet}`
}

function floorColor(prize: Prize | FeatureKind) {
  if (typeof prize !== 'number') return isFeature(prize) ? '#5fd0b4' : prize === 'grand' ? '#ff6161' : '#ff9cdd'
  return prize >= 250 ? '#ffc233' : prize >= 100 ? '#70acfe' : '#fff1cf'
}

/** `at` is the floor the wolf has reached, from 0. `done` lights up the one it stopped at. */
export function drawClimb(c: C, w: number, h: number, ratio: number, time: number, at: number, done: boolean, bet: number, hud: Hud) {
  sky(c, w, h, time, 0)
  // Night falls on the way up
  c.fillStyle = `rgba(8,6,40,${clamp(at / FLOORS.length) * 0.75})`
  c.fillRect(0, 0, w, h)
  const tall = 50
  const wide = Math.min(w * 0.6, 260)
  const left = w * 0.6 - wide / 2
  const eye = h * 0.62
  const yOf = (floor: number) => eye - (floor - at) * tall
  c.lineWidth = 4
  c.lineJoin = 'round'
  c.strokeStyle = '#000'

  const ground = yOf(-0.5)
  if (ground < h) {
    c.fillStyle = '#5fae5c'
    c.fillRect(0, ground, w, h - ground)
    c.beginPath()
    c.moveTo(0, ground)
    c.lineTo(w, ground)
    c.stroke()
  }
  const roof = yOf(FLOORS.length - 0.5)
  if (roof > -90) {
    c.fillStyle = '#ff61a8'
    c.beginPath()
    c.moveTo(left - 18, roof)
    c.lineTo(left + wide / 2, roof - 76)
    c.lineTo(left + wide + 18, roof)
    c.closePath()
    c.fill()
    c.stroke()
  }
  FLOORS.forEach(({ prize }, floor) => {
    const y = yOf(floor) - tall / 2
    if (y > h || y < -tall) return
    const here = Math.round(at) === floor
    c.globalAlpha = done && !here ? 0.45 : 1
    c.fillStyle = here && (!done || Math.floor(time / 120) % 2) ? '#ffe927' : floorColor(prize)
    c.fillRect(left, y, wide, tall)
    c.strokeRect(left, y, wide, tall)
    for (const x of [left + 13, left + wide - 25]) {
      c.fillStyle = here ? '#fff' : '#33406e'
      c.fillRect(x, y + 14, 12, 20)
      c.lineWidth = 2
      c.strokeRect(x, y + 14, 12, 20)
      c.lineWidth = 4
    }
    label(c, prizeText(prize, bet).toUpperCase(), left + wide / 2, y + tall / 2, here ? 26 : 21)
    c.globalAlpha = 1
  })
  const size = 96
  c.save()
  c.translate(left - 32, eye + Math.sin(at * Math.PI * 2) * 4)
  c.rotate(done ? 0 : Math.sin(at * Math.PI * 2) * 0.12)
  c.drawImage(picture('wolf', size * ratio), -size / 2, -size / 2, size, size)
  c.restore()
  c.fillStyle = 'rgba(8,6,40,.85)'
  c.fillRect(0, 0, w, 90)
  drawHud(c, w, hud)
}

const HOUSE: Picture[] = ['straw', 'straw', 'wood', 'bricks']

/** The wolf blows every house away to show what's inside. */
export function drawHouses(c: C, w: number, h: number, ratio: number, time: number, { levels, opened }: HousesView, hud: Hud) {
  const blowing = [...opened.values()].some((o) => o.for < 350)
  sky(c, w, h, time, blowing ? 2 : 0)
  const rows = levels.length / 5
  const cell = Math.min((w - 20) / 5, (h - 106) / rows, 132)
  const left = (w - cell * 5) / 2
  const spare = h - 96 - cell * rows
  const top = 92 + Math.min(spare * 0.2, 40)
  levels.forEach((level, spot) => {
    const x = left + (spot % 5) * cell
    const y = top + Math.floor(spot / 5) * cell
    const open = opened.get(spot)
    c.lineWidth = 3
    c.fillStyle = open ? '#ffe927' : level ? '#6fae5c' : '#3f7a4a'
    c.strokeStyle = '#000'
    c.beginPath()
    c.roundRect(x + 2, y + 2, cell - 4, cell - 4, 10)
    c.fill()
    c.stroke()
    if (open) label(c, open.text, x + cell / 2, y + cell / 2, Math.min(cell * 0.36, (cell * 1.7) / open.text.length), '#fff')
  })
  // On top of everything, so they fly over the others
  levels.forEach((level, spot) => {
    const flight = (opened.get(spot)?.for ?? 0) / 480
    if (!level || flight >= 1) return
    const size = cell * 0.84
    c.save()
    c.translate(left + ((spot % 5) + 0.5) * cell + flight * w * 0.7, top + (Math.floor(spot / 5) + 0.5) * cell - flight * h * 0.45)
    c.rotate(flight * 7)
    c.drawImage(picture(HOUSE[level]!, size * ratio), -size / 2, -size / 2, size, size)
    c.restore()
  })
  const wolf = Math.min(170, spare * 0.95)
  if (wolf > 60) {
    const y = h - wolf * 0.48
    if (blowing) {
      c.strokeStyle = '#fff'
      c.lineCap = 'round'
      for (let i = 0; i < 14; i++) {
        const run = wrap(time / 380 + i * 0.381, 1)
        const angle = -0.35 - (i / 13) * 1.5
        const from = wolf * 0.4 + run * h * 0.5
        c.globalAlpha = (1 - run) * 0.8
        c.lineWidth = 3 + (i % 3) * 2
        c.beginPath()
        c.moveTo(w * 0.24 + Math.cos(angle) * from, y + Math.sin(angle) * from)
        c.lineTo(w * 0.24 + Math.cos(angle) * (from + 36), y + Math.sin(angle) * (from + 36))
        c.stroke()
      }
      c.globalAlpha = 1
    }
    c.save()
    c.translate(w * 0.24, y)
    c.rotate(blowing ? -0.2 : 0)
    const swell = blowing ? 1.06 + Math.sin(time / 30) * 0.03 : 1
    c.drawImage(picture('wolf', wolf * ratio), (-wolf / 2) * swell, (-wolf / 2) * swell, wolf * swell, wolf * swell)
    c.restore()
  }
  drawHud(c, w, hud)
}
