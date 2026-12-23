import type { SymbolId } from './rules'

export type Picture = SymbolId | 'straw' | 'wood' | 'bricks' | 'builder'
type C = CanvasRenderingContext2D

// Every picture is drawn in a box from -50 to 50, then kept, so the reels only copy images.
const kept = new Map<string, HTMLCanvasElement>()

// Pictures with words are drawn again once the font is in.
void document.fonts.load('20px tusker-7600').then(() => kept.clear(), () => {})

export function picture(id: Picture, size: number): HTMLCanvasElement {
  const pixels = Math.max(16, Math.round(size))
  const key = `${id} ${pixels}`
  let canvas = kept.get(key)
  if (!canvas) {
    if (kept.size > 80) kept.clear()
    canvas = document.createElement('canvas')
    canvas.width = canvas.height = pixels
    const c = canvas.getContext('2d')!
    c.scale(pixels / 100, pixels / 100)
    c.translate(50, 50)
    c.lineJoin = c.lineCap = 'round'
    c.strokeStyle = '#000'
    c.lineWidth = 4
    DRAW[id](c)
    kept.set(key, canvas)
  }
  return canvas
}

function shape(c: C, fill: string, path: () => void) {
  c.fillStyle = fill
  c.beginPath()
  path()
  c.fill()
  c.stroke()
}
const oval = (c: C, x: number, y: number, rx: number, ry: number, turn = 0) => c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2)
function poly(c: C, ...points: [number, number][]) {
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
}
function dot(c: C, x: number, y: number, r: number, color = '#000') {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
}

function pig(c: C) {
  shape(c, '#ff8fb8', () => poly(c, [-34, -10], [-36, -34], [-12, -24]))
  shape(c, '#ff8fb8', () => poly(c, [34, -10], [36, -34], [12, -24]))
  shape(c, '#ffb3d1', () => oval(c, 0, 8, 37, 33))
  dot(c, -24, 18, 6, '#ff8fb8')
  dot(c, 24, 18, 6, '#ff8fb8')
  shape(c, '#ff8fb8', () => oval(c, 0, 14, 15, 11))
  dot(c, -5, 14, 3)
  dot(c, 5, 14, 3)
  c.beginPath()
  c.arc(0, 24, 10, 0.35, Math.PI - 0.35)
  c.stroke()
}
function hardHat(c: C) {
  shape(c, '#ffd23f', () => {
    c.moveTo(-34, 14)
    c.bezierCurveTo(-34, -40, 34, -40, 34, 14)
    c.closePath()
  })
  shape(c, '#ffe98a', () => c.roundRect(-8, -31, 16, 44, 6))
  shape(c, '#ffb01f', () => c.roundRect(-44, 11, 88, 13, 6))
  c.fillStyle = '#ffffffa0'
  c.fillRect(-25, -8, 6, 14)
}
function eyes(c: C) {
  for (const x of [-14, 14]) {
    dot(c, x, -2, 5)
    dot(c, x - 1.5, -4, 1.8, '#fff')
  }
}

function shack(c: C, wall: string, roof: string, detail: () => void) {
  shape(c, wall, () => c.rect(-32, -8, 64, 50))
  c.save()
  c.beginPath()
  c.rect(-30, -6, 60, 46)
  c.clip()
  detail()
  c.restore()
  shape(c, roof, () => poly(c, [-44, -6], [0, -44], [44, -6]))
  shape(c, '#5b3216', () => c.roundRect(-10, 12, 20, 30, [10, 10, 0, 0]))
  dot(c, 5, 28, 2, '#ffc233')
}

const DRAW: Record<Picture, (c: C) => void> = {
  wild(c) {
    shack(c, '#ffd23f', '#ff9f1c', () => {})
    c.font = '900 23px tusker-7600, Impact, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineWidth = 7
    c.strokeText('WILD', 0, 2)
    c.fillStyle = '#fff'
    c.fillText('WILD', 0, 2)
  },
  wolf(c) {
    shape(c, '#5c6784', () => poly(c, [-36, 0], [-40, -44], [-10, -24]))
    shape(c, '#5c6784', () => poly(c, [36, 0], [40, -44], [10, -24]))
    shape(c, '#7d8aa8', () => poly(c, [-38, -4], [-14, -27], [14, -27], [38, -4], [30, 22], [0, 44], [-30, 22]))
    shape(c, '#e3e8f2', () => oval(c, 0, 22, 19, 17))
    c.lineWidth = 3
    for (const side of [-1, 1]) {
      c.fillStyle = '#ffe927'
      c.beginPath()
      oval(c, side * 16, -5, 8, 6, side * 0.35)
      c.fill()
      c.stroke()
      dot(c, side * 14, -4, 3)
    }
    shape(c, '#222', () => oval(c, 0, 11, 8, 6))
    shape(c, '#8c1d2f', () => oval(c, 0, 29, 9, 6))
    c.fillStyle = '#fff'
    for (const x of [-5, 5]) {
      c.beginPath()
      poly(c, [x - 3, 24], [x + 3, 24], [x, 30])
      c.fill()
    }
  },
  brickPig(c) {
    pig(c)
    // The boss: gold crown and shades
    shape(c, '#ffc233', () => poly(c, [-23, -18], [-27, -45], [-11, -32], [0, -48], [11, -32], [27, -45], [23, -18]))
    dot(c, 0, -27, 4, '#ff3d6e')
    c.fillStyle = '#111'
    c.beginPath()
    c.roundRect(-26, -10, 22, 14, 5)
    c.roundRect(4, -10, 22, 14, 5)
    c.rect(-6, -8, 12, 4)
    c.fill()
    c.fillStyle = '#ffffff90'
    c.fillRect(-21, -7, 7, 3)
    c.fillRect(9, -7, 7, 3)
  },
  woodPig(c) {
    pig(c)
    eyes(c)
    // Lumberjack beanie
    shape(c, '#e0413a', () => {
      c.moveTo(-28, -14)
      c.quadraticCurveTo(-24, -45, 0, -45)
      c.quadraticCurveTo(24, -45, 28, -14)
      c.closePath()
    })
    shape(c, '#fff', () => c.roundRect(-31, -21, 62, 11, 5))
  },
  strawPig(c) {
    pig(c)
    eyes(c)
    shape(c, '#ffd86b', () => {
      c.moveTo(-19, -18)
      c.quadraticCurveTo(-17, -43, 0, -43)
      c.quadraticCurveTo(17, -43, 19, -18)
      c.closePath()
    })
    shape(c, '#ffd86b', () => oval(c, 0, -17, 40, 7))
    c.fillStyle = '#5fd0b4'
    c.fillRect(-17, -29, 34, 6)
  },
  pint(c) {
    shape(c, '#21100a', () => poly(c, [-25, -22], [25, -22], [18, 42], [-18, 42]))
    shape(c, '#fff1cf', () => {
      c.moveTo(-28, -18)
      c.bezierCurveTo(-36, -38, -14, -42, -10, -34)
      c.bezierCurveTo(-4, -48, 14, -44, 13, -34)
      c.bezierCurveTo(26, -42, 35, -28, 27, -18)
      c.closePath()
    })
    c.strokeStyle = '#ffffff70'
    c.lineWidth = 5
    c.beginPath()
    c.moveTo(-15, -8)
    c.lineTo(-11, 28)
    c.stroke()
  },
  brick(c) {
    for (const [x, y] of [[-40, 6], [2, 6], [-19, -22]] as const) {
      shape(c, '#e0563f', () => c.roundRect(x, y, 38, 25, 4))
      c.fillStyle = '#ffffff50'
      c.fillRect(x + 5, y + 5, 26, 5)
    }
  },
  log(c) {
    for (const [x, y] of [[-20, 16], [20, 16], [0, -14]] as const) {
      shape(c, '#8a5128', () => oval(c, x, y, 20, 20))
      c.lineWidth = 2.5
      c.strokeStyle = '#8a5128'
      dot(c, x, y, 14, '#e8b878')
      for (const r of [9, 4]) {
        c.beginPath()
        c.arc(x, y, r, 0, Math.PI * 2)
        c.stroke()
      }
      c.lineWidth = 4
      c.strokeStyle = '#000'
    }
  },
  hay(c) {
    shape(c, '#ffd23f', () => c.roundRect(-38, -20, 76, 50, 10))
    c.strokeStyle = '#d99a1c'
    c.lineWidth = 3
    for (let i = 0; i < 11; i++) {
      c.beginPath()
      c.moveTo(-31 + i * 6, -12 + (i % 3) * 5)
      c.lineTo(-27 + i * 5.5, 18 + (i % 2) * 5)
      c.stroke()
    }
    c.strokeStyle = '#a1430f'
    c.lineWidth = 5
    for (const x of [-16, 16]) {
      c.beginPath()
      c.moveTo(x, -19)
      c.lineTo(x, 29)
      c.stroke()
    }
  },
  hat: hardHat,
  builder(c) {
    pig(c)
    eyes(c)
    c.save()
    c.translate(0, -23)
    c.scale(0.8, 0.8)
    hardHat(c)
    c.restore()
  },
  straw: (c) =>
    shack(c, '#ffe08a', '#f2b632', () => {
      c.strokeStyle = '#d99a1c'
      c.lineWidth = 2.5
      for (let x = -28; x < 32; x += 6) {
        c.beginPath()
        c.moveTo(x, -8)
        c.lineTo(x + 3, 42)
        c.stroke()
      }
      c.strokeStyle = '#000'
      c.lineWidth = 4
    }),
  wood: (c) =>
    shack(c, '#c98a4b', '#7a4520', () => {
      c.lineWidth = 2.5
      for (let y = 4; y < 42; y += 11) {
        c.beginPath()
        c.moveTo(-32, y)
        c.lineTo(32, y)
        c.stroke()
      }
      c.lineWidth = 4
    }),
  bricks: (c) =>
    shack(c, '#e0563f', '#5c6784', () => {
      c.strokeStyle = '#ffd9cf'
      c.lineWidth = 2.5
      for (let row = 0; row < 5; row++) {
        c.beginPath()
        c.moveTo(-32, row * 10)
        c.lineTo(32, row * 10)
        for (let x = -30 + (row % 2) * 9; x < 32; x += 18) {
          c.moveTo(x, row * 10)
          c.lineTo(x, row * 10 + 10)
        }
        c.stroke()
      }
      c.strokeStyle = '#000'
      c.lineWidth = 4
    }),
}
