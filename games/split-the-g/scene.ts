import { TARGET } from './sim'

/** The drawing's own size. The page scales it to fit. */
export const WIDTH = 360
export const HEIGHT = 470

const TOP = 110
const BOTTOM = 440
const MIDDLE = WIDTH / 2
const yOf = (level: number) => BOTTOM - (level / 100) * (BOTTOM - TOP)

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

export interface View {
  level: number
  pouring: boolean
  spilled: boolean
  /** Show where the middle of the G was. */
  reveal: boolean
  /** Milliseconds, for the bubbles and the stream's wobble. */
  time: number
}

export function drawScene(c: CanvasRenderingContext2D, view: View) {
  const { level, pouring, spilled, reveal, time } = view
  const surface = yOf(level)
  const foam = Math.min(30, level * 0.6)
  c.clearRect(0, 0, WIDTH, HEIGHT)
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
  if (pouring) {
    c.fillStyle = '#3a1d10'
    c.fillRect(MIDDLE - 5 + Math.sin(time / 60), TOP, 10, BOTTOM - TOP)
  }
  if (level > 0) {
    c.fillStyle = '#fff1cf'
    c.fillRect(0, surface - foam, WIDTH, foam + 1)
    c.fillStyle = '#21100a'
    c.fillRect(0, surface, WIDTH, BOTTOM - surface)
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
    c.beginPath()
    c.moveTo(0, surface)
    c.lineTo(WIDTH, surface)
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
  if (pouring) {
    c.fillStyle = '#3a1d10'
    c.fillRect(MIDDLE - 5, 60, 10, TOP - 60)
  }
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
}
