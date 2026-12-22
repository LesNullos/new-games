export type Phase = 'ground' | 'flying' | 'crashed'

export interface View {
  phase: Phase
  /** Natural log of the exact multiplier. Never pass the rounded one: the world would move in steps. */
  climb: number
  time: number
  picture?: HTMLImageElement
}

interface Bit {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  color: string
  gravity: number
}

const CONFETTI = ['#ff9cdd', '#5fd0b4', '#ffe927', '#70acfe', '#ffffff']
const SKY = [
  [112, 172, 254],
  [255, 140, 170],
  [120, 60, 170],
  [18, 14, 48],
] as const

/** Things to fly past, by the multiplier where they show up. */
const PLANETS = [
  { at: 10, x: 0.2, size: 46, color: '#e9eef3', ring: false },
  { at: 20, x: 0.82, size: 54, color: '#ff6161', ring: false },
  { at: 30, x: 0.2, size: 58, color: '#ffc233', ring: true },
  { at: 40, x: 0.8, size: 70, color: '#5fd0b4', ring: true },
]

const wrap = (value: number, size: number) => ((value % size) + size) % size

function skyAt(heat: number) {
  const at = heat * (SKY.length - 1)
  const i = Math.min(SKY.length - 2, Math.floor(at))
  const mix = (n: 0 | 1 | 2) => Math.round(SKY[i]![n] + (SKY[i + 1]![n] - SKY[i]![n]) * (at - i))
  return `rgb(${mix(0)},${mix(1)},${mix(2)})`
}

/** How far the world has moved. The square makes the climb speed up the whole way. */
const distance = (climb: number) => 500 * climb + 900 * climb * climb

/** Peep holds the middle of the screen while the world rushes past, faster and faster. */
export function createScene(calm: boolean) {
  let last = 0
  let lift = 0
  let shake = 0
  let flash = 0
  let fallSpeed = 0
  let fallen = 0
  let spin = 0
  let peepY = 0
  let width = 0
  let bits: Bit[] = []
  let jumpers: { x: number; age: number; side: number; name: string; won: string }[] = []

  function spray(count: number, speed: number, make: () => Partial<Bit>) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const v = speed * (0.3 + Math.random() * 0.7)
      bits.push({
        x: width / 2,
        y: peepY,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        age: 0,
        life: 1,
        size: 7,
        color: '#fff',
        gravity: 500,
        ...make(),
      })
    }
  }
  const any = (colors: string[]) => colors[Math.floor(Math.random() * colors.length)]!

  return {
    reset() {
      lift = fallSpeed = fallen = spin = shake = flash = 0
      bits = []
      jumpers = []
    },
    /** Someone cashed out: they float away with their winnings. */
    jump(name: string, won: string) {
      const side = jumpers.length % 2 ? 1 : -1
      jumpers.push({ x: width / 2, age: 0, side, name, won })
    },
    milestone() {
      shake = Math.max(shake, 5)
      spray(14, 260, () => ({ color: any(CONFETTI), life: 0.6, size: 5, gravity: 0 }))
    },
    win() {
      flash = 0.5
      spray(90, 620, () => ({ color: any(CONFETTI), life: 1.6, size: 5 + Math.random() * 6 }))
    },
    crash() {
      shake = 22
      flash = 1
      fallSpeed = -260
      spray(46, 480, () => ({ color: any(['#ff6161', '#ffa24b', '#ffe927', '#444']), life: 0.9, size: 6 + Math.random() * 9 }))
    },

    draw(c: CanvasRenderingContext2D, w: number, height: number, view: View) {
      const { phase, climb, time, picture } = view
      const dt = Math.min(0.05, Math.max(0, (time - last) / 1000))
      last = time
      width = w
      const heat = Math.min(1, climb / 2.5)
      const flying = phase === 'flying'
      const travelled = distance(climb)

      if (flying) lift += (1 - lift) * (1 - Math.exp(-dt * 2.2))
      shake *= Math.exp(-dt * 6)
      flash = Math.max(0, flash - dt * 3)
      const rumble = calm ? 0 : shake + (flying ? heat * 2.5 : 0)

      c.save()
      c.fillStyle = skyAt(heat)
      c.fillRect(0, 0, w, height)
      c.translate((Math.random() - 0.5) * rumble, (Math.random() - 0.5) * rumble)
      c.lineJoin = c.lineCap = 'round'
      c.strokeStyle = '#000'

      c.fillStyle = '#fff'
      c.globalAlpha = Math.max(0, heat * 1.5 - 0.5)
      for (let i = 0; i < 45; i++) {
        c.fillRect((i * 97) % w, wrap(i * 61 + travelled * (0.08 + (i % 3) * 0.05), height), 2 + (i % 2), 2 + (i % 2))
      }
      for (const planet of PLANETS) {
        const y = height * 0.45 + (travelled - distance(Math.log(planet.at))) * 0.3
        if (y < -120 || y > height + 120) continue
        const x = planet.x * w
        c.globalAlpha = 1
        c.lineWidth = 4
        c.fillStyle = planet.color
        c.beginPath()
        c.arc(x, y, planet.size, 0, Math.PI * 2)
        c.fill()
        c.stroke()
        c.fillStyle = 'rgba(0,0,0,.14)'
        for (const [dx, dy, r] of [[-0.35, -0.3, 0.2], [0.3, 0.1, 0.26], [-0.2, 0.45, 0.14]] as const) {
          c.beginPath()
          c.arc(x + dx * planet.size, y + dy * planet.size, r * planet.size, 0, Math.PI * 2)
          c.fill()
        }
        if (planet.ring) {
          for (const [width, color] of [[11, '#000'], [6, '#fff4c7']] as const) {
            c.lineWidth = width
            c.strokeStyle = color
            c.beginPath()
            c.ellipse(x, y, planet.size * 1.6, planet.size * 0.35, -0.3, 0, Math.PI)
            c.stroke()
          }
          c.strokeStyle = '#000'
        }
        c.fillStyle = '#fff'
      }
      // Far clouds drift, near ones rush: that's what gives it depth.
      for (let i = 0; i < 7; i++) {
        const near = 0.45 + (i % 3) * 0.35
        const x = wrap(i * 137, w + 80) - 40
        const y = wrap(i * 173 + travelled * near, height + 200) - 100
        c.globalAlpha = (1 - heat * 0.85) * (0.45 + near * 0.4)
        c.beginPath()
        c.ellipse(x, y, 40 * near, 14 * near, 0, 0, Math.PI * 2)
        c.ellipse(x + 14 * near, y - 11 * near, 21 * near, 16 * near, 0, 0, Math.PI * 2)
        c.fill()
      }
      if (flying && !calm) {
        c.strokeStyle = '#fff'
        c.lineWidth = 3
        for (let i = 0; i < 14; i++) {
          c.globalAlpha = heat * (0.25 + (i % 4) * 0.12)
          const x = wrap(i * 71 + 13, w)
          const length = 30 + heat * 110
          const y = wrap(i * 131 + travelled * 2.2, height + 300) - 150
          c.beginPath()
          c.moveTo(x, y)
          c.lineTo(x, y + length)
          c.stroke()
        }
        c.strokeStyle = '#000'
      }
      c.globalAlpha = 1

      const ground = height - 34 + travelled
      if (ground < height + 10) {
        c.fillStyle = '#5fd0b4'
        c.lineWidth = 4
        c.fillRect(-30, ground, w + 60, 90)
        c.strokeRect(-30, ground, w + 60, 90)
      }

      const rest = height - 78
      peepY = rest + (height * 0.58 - rest) * lift
      if (flying) peepY += Math.sin(time / 260) * 7 * lift
      if (phase === 'ground') peepY += Math.sin(time / 420) * 2
      if (phase === 'crashed') {
        fallSpeed += 1900 * dt
        fallen += fallSpeed * dt
        spin += dt * 9
      }
      const sway = flying ? Math.sin(time / 410) * (4 + heat * 12) * lift : 0

      if (flying && !calm && Math.random() < dt * (25 + heat * 60)) {
        bits.push({
          x: w / 2 + sway + (Math.random() - 0.5) * 16,
          y: peepY + 48,
          vx: (Math.random() - 0.5) * 50,
          vy: 160 + heat * 320,
          age: 0,
          life: 0.7,
          size: 6 + Math.random() * 7,
          color: any(['#ffa24b', '#ffe927', '#ffffff']),
          gravity: 0,
        })
      }
      bits = bits.filter((b) => (b.age += dt) < b.life)
      for (const b of bits) {
        b.vy += b.gravity * dt
        b.vx *= Math.exp(-dt * 1.5)
        b.x += b.vx * dt
        b.y += b.vy * dt
        c.globalAlpha = 1 - b.age / b.life
        c.fillStyle = b.color
        c.beginPath()
        c.arc(b.x, b.y, b.size * (1 - (b.age / b.life) * 0.5), 0, Math.PI * 2)
        c.fill()
      }
      c.globalAlpha = 1

      jumpers = jumpers.filter((j) => (j.age += dt) < 2.6)
      for (const j of jumpers) {
        const x = Math.max(46, Math.min(w - 46, j.x + j.side * (30 + (1 - Math.exp(-j.age * 2)) * w * 0.3)))
        const y = peepY - 20 + j.age * 95
        c.globalAlpha = Math.min(1, (2.6 - j.age) * 2)
        c.lineWidth = 3
        c.fillStyle = '#5fd0b4'
        c.beginPath()
        c.arc(x, y - 24, 22, Math.PI, 0)
        c.closePath()
        c.fill()
        c.stroke()
        c.lineWidth = 2
        c.beginPath()
        c.moveTo(x - 20, y - 24)
        c.lineTo(x, y)
        c.lineTo(x + 20, y - 24)
        c.stroke()
        c.textAlign = 'center'
        c.lineWidth = 4
        c.fillStyle = '#fff'
        c.font = '900 14px -apple-system, sans-serif'
        c.strokeText(j.name, x, y + 14)
        c.fillText(j.name, x, y + 14)
        c.fillStyle = '#ffe927'
        c.font = '900 18px -apple-system, sans-serif'
        c.strokeText(j.won, x, y + 33)
        c.fillText(j.won, x, y + 33)
      }
      c.globalAlpha = 1

      c.save()
      c.translate(w / 2 + sway, peepY + fallen)
      c.rotate(phase === 'crashed' ? spin : sway * 0.012)
      if (flying) {
        const flame = 24 + heat * 34 + Math.sin(time / 34) * 7
        c.lineWidth = 3
        c.fillStyle = '#ffa24b'
        c.beginPath()
        c.moveTo(-14, 36)
        c.quadraticCurveTo(-10, 40 + flame * 0.6, 0, 38 + flame)
        c.quadraticCurveTo(10, 40 + flame * 0.6, 14, 36)
        c.fill()
        c.stroke()
        c.fillStyle = '#ffe927'
        c.beginPath()
        c.ellipse(0, 40, 6, flame * 0.4, 0, 0, Math.PI * 2)
        c.fill()
      }
      const flutter = Math.sin(time / (flying ? 70 : 300)) * (flying ? 6 : 2)
      c.lineWidth = 4
      c.fillStyle = '#ff6161'
      c.beginPath()
      c.moveTo(-24, 14)
      c.quadraticCurveTo(-42, 28, -40 + flutter, 46)
      c.quadraticCurveTo(0, 36 - flutter, 40 + flutter, 46)
      c.quadraticCurveTo(42, 28, 24, 14)
      c.closePath()
      c.fill()
      c.stroke()

      c.beginPath()
      c.arc(0, 0, 34, 0, Math.PI * 2)
      c.fillStyle = '#ffe927'
      c.fill()
      if (picture?.complete && picture.naturalWidth) {
        c.save()
        c.clip()
        const scale = 68 / Math.min(picture.naturalWidth, picture.naturalHeight)
        const pw = picture.naturalWidth * scale
        const ph = picture.naturalHeight * scale
        c.drawImage(picture, -pw / 2, -ph / 2, pw, ph)
        c.restore()
      } else {
        c.fillStyle = '#000'
        const eye = 4 + heat * 2
        c.beginPath()
        c.arc(-11, -6, eye, 0, Math.PI * 2)
        c.arc(11, -6, eye, 0, Math.PI * 2)
        c.fill()
        c.beginPath()
        if (phase === 'crashed') c.arc(0, 14, 7, 0, Math.PI * 2)
        else c.arc(0, 4, 15, 0.2, Math.PI - 0.2)
        c.stroke()
      }
      c.beginPath()
      c.arc(0, 0, 34, 0, Math.PI * 2)
      c.stroke()
      c.restore()
      c.restore()

      if (flash > 0 && !calm) {
        c.fillStyle = `rgba(255,255,255,${flash * 0.7})`
        c.fillRect(0, 0, w, height)
      }
    },
  }
}
