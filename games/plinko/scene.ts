import { ROWS, SLOTS } from './rules'

export interface BallView {
  x: number
  y: number
  color: string
  /** 1 right after a bounce, fading to 0. */
  squash: number
  trail: { x: number; y: number }[]
}

export const SLOT_COLORS = ['#ff3d6e', '#ff7a3d', '#ffc233', '#5fd0b4', '#70acfe', '#a98bff']
export const slotColor = (slot: number) => SLOT_COLORS[Math.min(slot, ROWS - slot)]!

/** Where everything sits in a board of this size. */
export function layout(width: number, height: number) {
  const gap = Math.min(width / 11.3, 46)
  const slotHeight = 40
  const top = 78
  const slotTop = height - slotHeight - 8
  const rowHeight = (slotTop - top - 8) / ROWS
  const radius = Math.min(10, gap * 0.28)
  const middle = width / 2
  return {
    gap,
    slotHeight,
    slotTop,
    radius,
    mouth: { x: middle, y: 40 },
    peg: (row: number, i: number) => ({ x: middle + (i - row / 2) * gap, y: top + row * rowHeight }),
    /** Where a ball rests on a peg, or in a slot after the last row. */
    spot: (row: number, rights: number) => ({
      x: middle + (rights - row / 2) * gap,
      y: row === ROWS ? slotTop + 4 : top + row * rowHeight - radius - 5,
    }),
  }
}

/** Soft round lights, painted once each: far cheaper on a phone than real blur. */
const lights = new Map<string, HTMLCanvasElement>()
function light(color: string) {
  let sprite = lights.get(color)
  if (!sprite) {
    sprite = document.createElement('canvas')
    sprite.width = sprite.height = 64
    const c = sprite.getContext('2d')!
    const glow = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    glow.addColorStop(0, color)
    glow.addColorStop(0.35, `${color}88`)
    glow.addColorStop(1, `${color}00`)
    c.fillStyle = glow
    c.fillRect(0, 0, 64, 64)
    lights.set(color, sprite)
  }
  return sprite
}

export function createScene(calm: boolean) {
  const pegs = new Map<number, { age: number; color: string }>()
  const slots = SLOTS.map(() => ({ age: 9, color: '#ffffff' }))
  let party = 0
  let kick = 0
  let last = 0
  let backdrop: HTMLCanvasElement | undefined

  const glow = (c: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, alpha: number) => {
    c.globalAlpha = Math.max(0, Math.min(1, alpha))
    c.drawImage(light(color), x - size, y - size, size * 2, size * 2)
    c.globalAlpha = 1
  }

  /** Everything that never moves, painted once per size. */
  function paintBackdrop(width: number, height: number, ratio: number) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    const c = canvas.getContext('2d')!
    c.scale(ratio, ratio)
    const { gap, slotTop } = layout(width, height)
    const middle = width / 2
    const sky = c.createLinearGradient(0, 0, 0, height)
    sky.addColorStop(0, '#160a3d')
    sky.addColorStop(0.55, '#4b1d8f')
    sky.addColorStop(1, '#c2408f')
    c.fillStyle = sky
    c.fillRect(0, 0, width, height)

    const board = c.createLinearGradient(0, 30, 0, slotTop)
    board.addColorStop(0, 'rgba(112,172,254,.30)')
    board.addColorStop(1, 'rgba(22,10,61,.62)')
    c.fillStyle = board
    c.beginPath()
    c.moveTo(middle - gap * 1.3, 46)
    c.lineTo(middle + gap * 1.3, 46)
    c.lineTo(middle + gap * 6.1, slotTop + 10)
    c.lineTo(middle - gap * 6.1, slotTop + 10)
    c.closePath()
    c.fill()
    return canvas
  }

  return {
    hitPeg(row: number, i: number, color: string) {
      pegs.set(row * 20 + i, { age: 0, color })
    },
    hitSlot(slot: number) {
      slots[slot] = { age: 0, color: slotColor(slot) }
      if (SLOTS[slot]! >= 6) party = 1
    },
    release() {
      kick = 1
    },

    draw(c: CanvasRenderingContext2D, width: number, height: number, ratio: number, time: number, balls: BallView[]) {
      const dt = Math.min(0.05, Math.max(0, (time - last) / 1000))
      last = time
      party = Math.max(0, party - dt / 1.6)
      kick = Math.max(0, kick - dt * 6)
      const { gap, slotHeight, slotTop, radius, mouth, peg } = layout(width, height)
      const middle = width / 2
      if (!backdrop || backdrop.width !== Math.round(width * ratio) || backdrop.height !== Math.round(height * ratio)) {
        backdrop = paintBackdrop(width, height, ratio)
      }
      c.drawImage(backdrop, 0, 0, width, height)

      // Slow sunrays, brighter during a big win
      c.fillStyle = '#fff'
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2 + (calm ? 0 : time / 9000)
        c.globalAlpha = 0.035 + party * 0.1
        c.beginPath()
        c.moveTo(middle, mouth.y)
        c.lineTo(middle + Math.cos(angle) * height * 1.3, mouth.y + Math.sin(angle) * height * 1.3)
        c.lineTo(middle + Math.cos(angle + 0.2) * height * 1.3, mouth.y + Math.sin(angle + 0.2) * height * 1.3)
        c.fill()
      }
      for (let i = 0; i < 26; i++) {
        c.globalAlpha = 0.3 + 0.35 * Math.sin(time / 600 + i * 1.9)
        c.fillRect((i * 89 + 17) % width, (i * 53 + 9) % (height * 0.6), 2, 2)
      }
      c.globalAlpha = 1

      // Chasing lights down both sides
      const bulbs = 15
      for (let i = 0; i < bulbs; i++) {
        const t = i / (bulbs - 1)
        const on = party > 0 ? Math.floor(time / 90 + i) % 2 === 0 : !calm && Math.floor(time / 130) % 5 === i % 5
        for (const side of [-1, 1]) {
          const x = middle + side * gap * (1.3 + 4.1 * t)
          const y = 46 + (slotTop - 56) * t
          if (on) glow(c, x, y, 13, '#ffe927', 0.8)
          c.fillStyle = on ? '#fff7b0' : '#8a5cc7'
          c.beginPath()
          c.arc(x, y, 3, 0, Math.PI * 2)
          c.fill()
        }
      }

      c.strokeStyle = '#000'
      for (let row = 0; row < ROWS; row++) {
        for (let i = 0; i <= row; i++) {
          const { x, y } = peg(row, i)
          const hit = pegs.get(row * 20 + i)
          const age = hit ? (hit.age += dt) : 9
          const heat = Math.max(0, 1 - age / 0.35)
          if (hit && age < 0.5) {
            glow(c, x, y, 26, hit.color, heat)
            if (!calm) {
              c.globalAlpha = 1 - age / 0.5
              c.strokeStyle = hit.color
              c.lineWidth = 2.5
              c.beginPath()
              c.arc(x, y, 6 + age * 44, 0, Math.PI * 2)
              c.stroke()
              c.globalAlpha = 1
              c.strokeStyle = '#000'
            }
          }
          const r = 4.5 + heat * 2.5
          c.lineWidth = 2
          c.fillStyle = heat > 0 ? '#fff' : '#d9c9ff'
          c.beginPath()
          c.arc(x, y, r, 0, Math.PI * 2)
          c.fill()
          c.stroke()
          c.fillStyle = '#fff'
          c.beginPath()
          c.arc(x - r * 0.3, y - r * 0.35, r * 0.35, 0, Math.PI * 2)
          c.fill()
        }
      }

      c.textAlign = 'center'
      c.textBaseline = 'middle'
      SLOTS.forEach((pays, i) => {
        const slot = slots[i]!
        slot.age += dt
        const color = slotColor(i)
        const heat = Math.max(0, 1 - slot.age / 0.7)
        const x = middle + (i - ROWS / 2) * gap
        const w = gap - 3
        const y = slotTop + (calm ? 0 : Math.sin(Math.min(1, slot.age / 0.35) * Math.PI) * 10)
        if (heat > 0) {
          const reach = pays >= 6 ? slotTop - 40 : 150
          const beam = c.createLinearGradient(0, slotTop, 0, slotTop - reach)
          beam.addColorStop(0, color)
          beam.addColorStop(1, `${color}00`)
          c.globalAlpha = heat * 0.75
          c.fillStyle = beam
          c.beginPath()
          c.moveTo(x - w / 2, slotTop)
          c.lineTo(x + w / 2, slotTop)
          c.lineTo(x + w * 0.9, slotTop - reach)
          c.lineTo(x - w * 0.9, slotTop - reach)
          c.fill()
          c.globalAlpha = 1
        }
        if (pays >= 30) glow(c, x, y + slotHeight / 2, 40, color, calm ? 0.5 : 0.55 + Math.sin(time / 260) * 0.3)
        // A bucket: solid side below, bright face on top
        c.lineWidth = 2.5
        c.fillStyle = '#000'
        c.beginPath()
        c.roundRect(x - w / 2, y + 4, w, slotHeight, 8)
        c.fill()
        c.fillStyle = heat > 0.55 ? '#fff' : color
        c.beginPath()
        c.roundRect(x - w / 2, y, w, slotHeight - 2, 8)
        c.fill()
        c.stroke()
        c.fillStyle = 'rgba(255,255,255,.4)'
        c.beginPath()
        c.roundRect(x - w / 2 + 3, y + 3, w - 6, 8, 5)
        c.fill()
        c.fillStyle = '#000'
        c.font = `900 ${Math.min(16, gap * 0.43)}px -apple-system, sans-serif`
        c.fillText(String(pays), x, y + slotHeight / 2 + 3)
      })

      c.globalCompositeOperation = 'lighter'
      for (const ball of balls) {
        ball.trail.forEach((p, i) => {
          const t = i / ball.trail.length
          glow(c, p.x, p.y, radius * (0.8 + t * 1.4), ball.color, t * 0.42)
        })
      }
      c.globalCompositeOperation = 'source-over'
      for (const ball of balls) {
        c.save()
        c.translate(ball.x, ball.y)
        if (!calm) c.scale(1 + ball.squash * 0.14, 1 - ball.squash * 0.14)
        c.fillStyle = ball.color
        c.strokeStyle = '#000'
        c.lineWidth = 2.5
        c.beginPath()
        c.arc(0, 0, radius, 0, Math.PI * 2)
        c.fill()
        c.stroke()
        c.strokeStyle = 'rgba(0,0,0,.22)'
        c.lineWidth = radius * 0.35
        c.beginPath()
        c.arc(0, 0, radius * 0.7, 0.2, 1.7)
        c.stroke()
        c.fillStyle = '#fff'
        c.beginPath()
        c.ellipse(-radius * 0.32, -radius * 0.38, radius * 0.3, radius * 0.2, -0.7, 0, Math.PI * 2)
        c.fill()
        c.restore()
      }

      // The chute, which kicks as it lets a ball go
      const y = 8 - kick * 5
      c.strokeStyle = '#000'
      c.lineWidth = 3
      c.fillStyle = '#ffc233'
      c.beginPath()
      c.moveTo(middle - 30, y)
      c.lineTo(middle + 30, y)
      c.lineTo(middle + 16, y + 26)
      c.lineTo(middle - 16, y + 26)
      c.closePath()
      c.fill()
      c.stroke()
      c.fillStyle = 'rgba(255,255,255,.5)'
      c.fillRect(middle - 22, y + 4, 44, 4)
      c.fillStyle = '#000'
      c.fillRect(middle - 12, y + 21, 24, 5)
    },
  }
}
