import { TARGET } from './sim'

/** The drawing's own size. The page scales it to fit. */
export const WIDTH = 360
export const HEIGHT = 470

const TOP = 110
const BOTTOM = 440
const MIDDLE = WIDTH / 2
/** Where the beer leaves the tap. */
const SPOUT = 66
const yOf = (level: number) => BOTTOM - (level / 100) * (BOTTOM - TOP)

export const TARGET_Y = yOf(TARGET)

function glassPath(c: CanvasRenderingContext2D) {
  c.beginPath()
  c.moveTo(MIDDLE - 98, TOP)
  c.bezierCurveTo(MIDDLE - 108, TOP + 120, MIDDLE - 70, TOP + 200, MIDDLE - 66, BOTTOM - 12)
  c.quadraticCurveTo(MIDDLE - 65, BOTTOM, MIDDLE - 52, BOTTOM)
  c.lineTo(MIDDLE + 52, BOTTOM)
  c.quadraticCurveTo(MIDDLE + 65, BOTTOM, MIDDLE + 66, BOTTOM - 12)
  c.bezierCurveTo(MIDDLE + 70, TOP + 200, MIDDLE + 108, TOP + 120, MIDDLE + 98, TOP)
  c.closePath()
}

/** Where someone's beer line ended up. */
export interface Mark {
  name: string
  level: number
  mine: boolean
  first: boolean
}

/** Names on both sides of the glass, each pointing at its own line. */
function drawMarks(c: CanvasRenderingContext2D, marks: Mark[]) {
  const GAP = 23
  const sorted = [...marks].sort((a, b) => b.level - a.level)
  for (const side of [-1, 1]) {
    const mine = sorted.filter((_, i) => i % 2 === (side < 0 ? 0 : 1))
    // Push names apart where people landed close together, then centre the group again.
    const ys = mine.map((m) => yOf(m.level))
    for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i]!, ys[i - 1]! + GAP)
    const shift = mine.reduce((sum, m, i) => sum + ys[i]! - yOf(m.level), 0) / (mine.length || 1)
    const lift = Math.max(shift, (ys.at(-1) ?? 0) - (BOTTOM - 14))
    mine.forEach((mark, i) => {
      const y = ys[i]! - Math.min(lift, ys[0]! - 40)
      const at = yOf(mark.level)
      const wall = MIDDLE + side * (68 + 34 * Math.min(1, mark.level / 80))
      c.font = '900 14px -apple-system, sans-serif'
      const name = mark.name.length > 9 ? `${mark.name.slice(0, 8)}…` : mark.name
      const width = c.measureText(name).width + 14
      const x = side < 0 ? 4 : WIDTH - 4 - width
      const edge = side < 0 ? x + width : x
      for (const [size, color] of [[6, '#000'], [3, mark.mine ? '#ffe927' : mark.first ? '#5fd0b4' : '#fff']] as const) {
        c.strokeStyle = color
        c.lineWidth = size
        c.beginPath()
        c.moveTo(edge, y)
        c.lineTo(wall, at)
        c.lineTo(wall - side * 26, at)
        c.stroke()
      }
      c.fillStyle = mark.mine ? '#ffe927' : mark.first ? '#5fd0b4' : '#fff'
      c.strokeStyle = '#000'
      c.lineWidth = 3
      c.beginPath()
      c.roundRect(x, y - 10, width, 20, 7)
      c.fill()
      c.stroke()
      c.fillStyle = '#000'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(name, x + width / 2, y + 1)
    })
  }
}

export interface View {
  level: number
  /** The falling beer, from 0 at the tap to 1 at the surface. */
  stream?: { top: number; bottom: number }
  /** From 1 while the beer lands to 0 when it's calm. */
  stir: number
  spilled: boolean
  /** Show where the middle of the G was. */
  reveal: boolean
  marks: Mark[]
  /** Milliseconds, for the bubbles and the stream's wobble. */
  time: number
}

export function drawScene(c: CanvasRenderingContext2D, view: View) {
  const { level, stream, stir, spilled, reveal, time } = view
  const surface = yOf(level)
  const foam = Math.min(30, level * 0.6)
  const wave = (x: number) => surface + Math.sin(x / 13 + time / 70) * 2.6 * stir + Math.sin(x / 29 - time / 110) * 2 * stir
  const surfaceLine = () => {
    c.beginPath()
    for (let x = 60; x <= WIDTH - 60; x += 6) c.lineTo(x, wave(x))
  }
  c.lineJoin = c.lineCap = 'round'
  c.strokeStyle = '#000'

  // Bar top
  c.fillStyle = '#c98a4b'
  c.fillRect(-WIDTH * 10, BOTTOM, WIDTH * 21, HEIGHT)
  c.lineWidth = 5
  c.beginPath()
  c.moveTo(-WIDTH * 10, BOTTOM)
  c.lineTo(WIDTH * 11, BOTTOM)
  c.stroke()

  // Glass and beer
  glassPath(c)
  c.fillStyle = '#ffffffb0'
  c.fill()
  c.save()
  c.clip()
  if (level > 0) {
    c.fillStyle = '#fff1cf'
    c.fillRect(0, surface - foam, WIDTH, foam + 6)
    c.fillStyle = '#21100a'
    surfaceLine()
    c.lineTo(WIDTH - 60, BOTTOM)
    c.lineTo(60, BOTTOM)
    c.fill()
    c.fillStyle = '#b98a5a'
    for (let i = 0; i < 26; i++) {
      const depth = (i * 47 + time * (0.02 + (i % 5) * 0.006)) % 330
      const y = BOTTOM - depth
      if (y < surface + 5) continue
      c.beginPath()
      c.arc(MIDDLE - 85 + ((i * 61) % 170), y, 1 + (i % 3) * 0.6, 0, Math.PI * 2)
      c.fill()
    }
  }
  c.restore()

  // Falling beer: it thins out as it speeds up, and breaks off at the tap when you stop
  if (stream && stream.bottom > stream.top) {
    const from = SPOUT + (surface - SPOUT) * stream.top
    const to = SPOUT + (surface - SPOUT) * stream.bottom
    const wobble = Math.sin(time / 45) * 1.2
    c.fillStyle = '#3a1d10'
    c.beginPath()
    c.moveTo(MIDDLE - 7, from)
    c.quadraticCurveTo(MIDDLE, from - (stream.top > 0 ? 14 : 0), MIDDLE + 7, from)
    c.quadraticCurveTo(MIDDLE + 5 + wobble, (from + to) / 2, MIDDLE + 4, to)
    c.lineTo(MIDDLE - 4, to)
    c.quadraticCurveTo(MIDDLE - 5 + wobble, (from + to) / 2, MIDDLE - 7, from)
    c.fill()
    if (stream.bottom >= 1 && level > 0) {
      c.fillStyle = '#fff1cf'
      for (let i = 0; i < 7; i++) {
        const t = (time / 260 + i / 7) % 1
        const side = i % 2 ? 1 : -1
        c.beginPath()
        c.arc(MIDDLE + side * (6 + t * (10 + i * 4)), surface - foam - Math.sin(t * Math.PI) * (8 + i * 2), 3 * (1 - t), 0, Math.PI * 2)
        c.fill()
      }
    }
  }

  // The G, centred on the target by its real ink, whatever font loads
  c.font = '92px tusker-7600, Impact, sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  const ink = c.measureText('G')
  const baseline = yOf(TARGET) + (ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2
  c.lineWidth = 7
  c.strokeText('G', MIDDLE, baseline)
  c.fillStyle = '#ffc233'
  c.fillText('G', MIDDLE, baseline)

  // The beer line stays readable across the G
  if (level > 0 && !spilled) {
    c.save()
    glassPath(c)
    c.clip()
    c.strokeStyle = '#fff1cf'
    c.lineWidth = 3
    surfaceLine()
    c.stroke()
    c.restore()
  }

  c.strokeStyle = '#ffffffa0'
  c.lineWidth = 7
  c.beginPath()
  c.moveTo(MIDDLE - 82, TOP + 28)
  c.quadraticCurveTo(MIDDLE - 84, TOP + 110, MIDDLE - 66, TOP + 175)
  c.stroke()

  c.strokeStyle = '#000'
  c.lineWidth = 5
  glassPath(c)
  c.stroke()

  if (spilled) {
    c.fillStyle = '#fff1cf'
    c.lineWidth = 4
    c.beginPath()
    c.moveTo(MIDDLE - 104, TOP + 6)
    c.bezierCurveTo(MIDDLE - 112, TOP - 34, MIDDLE - 50, TOP - 34, MIDDLE - 40, TOP - 24)
    c.bezierCurveTo(MIDDLE - 20, TOP - 46, MIDDLE + 24, TOP - 44, MIDDLE + 38, TOP - 24)
    c.bezierCurveTo(MIDDLE + 60, TOP - 36, MIDDLE + 114, TOP - 30, MIDDLE + 104, TOP + 6)
    c.lineTo(MIDDLE + 100, TOP + 90)
    c.quadraticCurveTo(MIDDLE + 91, TOP + 104, MIDDLE + 83, TOP + 88)
    c.lineTo(MIDDLE + 78, TOP + 16)
    c.lineTo(MIDDLE - 62, TOP + 16)
    c.lineTo(MIDDLE - 66, TOP + 52)
    c.quadraticCurveTo(MIDDLE - 75, TOP + 66, MIDDLE - 84, TOP + 50)
    c.closePath()
    c.fill()
    c.stroke()
  }

  // Tap
  c.lineWidth = 4
  c.fillStyle = '#d5dce4'
  c.fillRect(MIDDLE - 11, 34, 22, 34)
  c.strokeRect(MIDDLE - 11, 34, 22, 34)
  c.fillRect(MIDDLE - 30, 14, 60, 22)
  c.strokeRect(MIDDLE - 30, 14, 60, 22)

  if (reveal) {
    c.strokeStyle = '#ff6161'
    c.lineWidth = 4
    c.setLineDash([9, 8])
    c.beginPath()
    c.moveTo(MIDDLE - 125, yOf(TARGET))
    c.lineTo(MIDDLE + 125, yOf(TARGET))
    c.stroke()
    c.setLineDash([])
  }
  drawMarks(c, view.marks)
}
