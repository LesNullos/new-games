import type { Runner } from './game'

export interface Racer {
  runner: Runner
  /** 0 at the start, 1 at the finish, a bit more once they've crossed it. */
  progress: number
  place: number
  mine: boolean
}

export interface View {
  mode: 'gate' | 'race' | 'podium'
  racers: Racer[]
  time: number
  /** 0 to 1: how wild the crowd is. */
  hype: number
  slow: boolean
}

const CROWD = ['#ff9cdd', '#5fd0b4', '#ffe927', '#70acfe', '#ffa24b', '#c891f3', '#ffffff']
const wrap = (value: number, size: number) => ((value % size) + size) % size

const pictures = new Map<string, HTMLImageElement>()
function pictureOf(url: string) {
  let image = pictures.get(url)
  if (!image) {
    image = new Image()
    image.src = url
    pictures.set(url, image)
  }
  return image.complete && image.naturalWidth ? image : undefined
}

/** A kangaroo with the runner's face, standing on (x, y). `hop` goes from 0 to 1 and repeats. */
export function drawRoo(c: CanvasRenderingContext2D, x: number, y: number, size: number, runner: Runner, hop: number, height = 0.42) {
  const s = size
  const air = Math.sin(Math.PI * hop) * (height ? 1 : 0)
  const line = Math.max(1.5, s * 0.05)
  c.save()
  c.lineJoin = c.lineCap = 'round'
  c.fillStyle = 'rgba(0,0,0,.3)'
  c.beginPath()
  c.ellipse(x, y, s * (0.42 - air * 0.12), s * 0.09, 0, 0, Math.PI * 2)
  c.fill()

  c.translate(x, y - air * height * s)
  c.rotate(height ? (hop - 0.5) * 0.34 : 0)
  const squash = height ? 1 - 0.14 * (1 - air) : 1
  c.scale(2 - squash, squash)
  c.strokeStyle = '#000'

  const swing = (hop - 0.5) * 0.34 * s * (height ? 1 : 0)
  for (const [width, color] of [[0.24, '#000'], [0.15, runner.color]] as const) {
    c.strokeStyle = color
    c.lineWidth = width * s
    c.beginPath()
    c.moveTo(-0.14 * s, -0.34 * s)
    c.quadraticCurveTo(-0.6 * s, -0.08 * s + swing, -0.92 * s, -0.34 * s - swing)
    c.stroke()
  }

  // Back foot: stretched behind on takeoff, reaching forward to land
  const reach = height ? -Math.cos(Math.PI * hop) : 0.4
  for (const [width, color] of [[0.2, '#000'], [0.11, runner.color]] as const) {
    c.strokeStyle = color
    c.lineWidth = width * s
    c.beginPath()
    c.moveTo(-0.1 * s, -0.24 * s)
    c.lineTo((-0.16 + reach * 0.16) * s, -0.08 * s)
    c.lineTo((0.06 + reach * 0.26) * s, -0.05 * s)
    c.stroke()
  }

  c.strokeStyle = '#000'
  c.lineWidth = line
  c.fillStyle = runner.color
  c.beginPath()
  c.ellipse(-0.02 * s, -0.48 * s, 0.25 * s, 0.36 * s, 0.4, 0, Math.PI * 2)
  c.fill()
  c.stroke()
  c.fillStyle = 'rgba(255,255,255,.55)'
  c.beginPath()
  c.ellipse(0.08 * s, -0.42 * s, 0.12 * s, 0.22 * s, 0.4, 0, Math.PI * 2)
  c.fill()

  for (const [width, color] of [[0.15, '#000'], [0.07, runner.color]] as const) {
    c.strokeStyle = color
    c.lineWidth = width * s
    c.beginPath()
    c.moveTo(0.14 * s, -0.62 * s)
    c.lineTo(0.32 * s, (-0.5 - air * 0.08) * s)
    c.stroke()
  }

  const hx = 0.2 * s
  const hy = -1.02 * s
  const r = 0.31 * s
  c.strokeStyle = '#000'
  c.lineWidth = line
  for (const side of [-1, 1]) {
    c.fillStyle = runner.color
    c.beginPath()
    c.ellipse(hx + side * 0.13 * s, hy - 0.36 * s, 0.085 * s, 0.21 * s, side * 0.25 - swing / s / 2, 0, Math.PI * 2)
    c.fill()
    c.stroke()
  }
  c.beginPath()
  c.arc(hx, hy, r, 0, Math.PI * 2)
  c.fillStyle = runner.color
  c.fill()
  const picture = runner.picture ? pictureOf(runner.picture) : undefined
  if (picture) {
    c.save()
    c.clip()
    const scale = (r * 2) / Math.min(picture.naturalWidth, picture.naturalHeight)
    const w = picture.naturalWidth * scale
    const h = picture.naturalHeight * scale
    c.drawImage(picture, hx - w / 2, hy - h / 2, w, h)
    c.restore()
  } else {
    c.fillStyle = '#000'
    c.font = `${s * 0.4}px tusker-7600, Impact, sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(runner.name[0] ?? '', hx, hy + s * 0.02)
  }
  c.beginPath()
  c.arc(hx, hy, r, 0, Math.PI * 2)
  c.stroke()
  c.restore()
}

/** The stadium at night, the race, and the podium. */
export function createScene(calm: boolean) {
  let last = 0
  let camera = 0
  let zoom = 0
  let dust: { x: number; y: number; age: number; size: number }[] = []
  let rockets: { x: number; y: number; age: number; color: string }[] = []

  function sky(c: CanvasRenderingContext2D, w: number, horizon: number, time: number, moved: number, hype: number) {
    const glow = c.createLinearGradient(0, 0, 0, horizon)
    glow.addColorStop(0, '#150d3b')
    glow.addColorStop(0.6, '#5a2a86')
    glow.addColorStop(1, '#ff8f6b')
    c.fillStyle = glow
    c.fillRect(0, 0, w, horizon)
    c.fillStyle = '#fff'
    for (let i = 0; i < 28; i++) {
      c.globalAlpha = 0.35 + 0.35 * Math.sin(time / 500 + i * 2)
      c.fillRect((i * 83) % w, (i * 37) % (horizon * 0.55), 2, 2)
    }
    c.globalAlpha = 1
    c.fillStyle = '#fff4c7'
    c.beginPath()
    c.arc(w * 0.82, horizon * 0.3, 15, 0, Math.PI * 2)
    c.fill()

    // Floodlights
    for (let i = 0; i < 3; i++) {
      const x = wrap(i * (w * 0.55) - moved * 0.25, w * 1.65) - w * 0.3
      const beam = c.createLinearGradient(0, horizon * 0.3, 0, horizon * 1.5)
      beam.addColorStop(0, 'rgba(255,250,210,.38)')
      beam.addColorStop(1, 'rgba(255,250,210,0)')
      c.fillStyle = beam
      c.beginPath()
      c.moveTo(x - 12, horizon * 0.3)
      c.lineTo(x + 12, horizon * 0.3)
      c.lineTo(x + 80, horizon * 1.5)
      c.lineTo(x - 80, horizon * 1.5)
      c.fill()
      c.fillStyle = '#0d0826'
      c.fillRect(x - 2.5, horizon * 0.3, 5, horizon * 0.7)
      c.fillRect(x - 17, horizon * 0.22, 34, 12)
      c.fillStyle = '#fffbe0'
      for (let k = 0; k < 3; k++) c.fillRect(x - 13 + k * 10, horizon * 0.22 + 3, 6, 6)
    }

    // The crowd bounces, and goes wild near the finish
    c.fillStyle = '#1d1147'
    c.fillRect(0, horizon - 40, w, 40)
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < w / 13 + 2; i++) {
        const index = i + Math.floor((moved * 0.5) / 13)
        const x = i * 13 - wrap(moved * 0.5, 13) + (row % 2) * 6
        const jump = Math.abs(Math.sin(time / (260 - hype * 120) + index * 1.7 + row)) * (2 + hype * 8)
        c.fillStyle = CROWD[wrap(index * 5 + row * 3, CROWD.length)]!
        c.beginPath()
        c.arc(x, horizon - 32 + row * 11 - jump, 5, 0, Math.PI * 2)
        c.fill()
      }
    }
    if (hype > 0.5 && !calm) {
      c.fillStyle = '#fff'
      for (let i = 0; i < 5; i++) {
        const spark = Math.sin(time / 47 + i * 91)
        if (spark < 0.86) continue
        c.beginPath()
        c.arc(wrap(i * 97 + Math.floor(time / 300) * 53, w), horizon - 28 + (i % 3) * 9, 9, 0, Math.PI * 2)
        c.fill()
      }
    }
  }

  function fireworks(c: CanvasRenderingContext2D, w: number, height: number, dt: number) {
    if (!calm && Math.random() < dt * 2.6) {
      rockets.push({
        x: w * (0.1 + Math.random() * 0.8),
        y: height * (0.06 + Math.random() * 0.28),
        age: 0,
        color: CROWD[Math.floor(Math.random() * CROWD.length)]!,
      })
    }
    rockets = rockets.filter((r) => (r.age += dt) < 1.1)
    for (const r of rockets) {
      const size = (1 - Math.exp(-r.age * 5)) * 62
      c.globalAlpha = 1 - r.age / 1.1
      c.fillStyle = r.color
      for (let i = 0; i < 22; i++) {
        const angle = (i / 22) * Math.PI * 2
        const reach = size * (i % 2 ? 1 : 0.6)
        c.beginPath()
        c.arc(r.x + Math.cos(angle) * reach, r.y + Math.sin(angle) * reach + r.age ** 2 * 26, 3, 0, Math.PI * 2)
        c.fill()
      }
    }
    c.globalAlpha = 1
  }

  function podium(c: CanvasRenderingContext2D, w: number, height: number, view: View, dt: number) {
    const { racers, time } = view
    const floor = height - 16
    sky(c, w, height * 0.62, time, 0, 1)
    c.fillStyle = '#2f8f74'
    c.fillRect(0, height * 0.62, w, height)
    fireworks(c, w, height, dt)
    const beam = c.createRadialGradient(w / 2, height * 0.5, 10, w / 2, height * 0.5, w * 0.6)
    beam.addColorStop(0, 'rgba(255,245,180,.5)')
    beam.addColorStop(1, 'rgba(255,245,180,0)')
    c.fillStyle = beam
    c.fillRect(0, 0, w, height)
    const block = Math.min(110, w * 0.29)
    const size = Math.min(88, height * 0.2)
    for (const [place, offset, tall, color] of [
      [2, -1, 0.17, '#d5dce4'],
      [3, 1, 0.11, '#ffa24b'],
      [1, 0, 0.26, '#ffe927'],
    ] as const) {
      const racer = racers.find((r) => r.place === place)
      if (!racer) continue
      const x = w / 2 + offset * (block + 2)
      const top = floor - height * tall
      c.lineWidth = 4
      c.strokeStyle = '#000'
      c.fillStyle = color
      c.fillRect(x - block / 2, top, block, floor - top)
      c.strokeRect(x - block / 2, top, block, floor - top)
      c.fillStyle = '#000'
      c.textAlign = 'center'
      c.textBaseline = 'top'
      c.font = '34px tusker-7600, Impact, sans-serif'
      c.fillText(String(place), x, top + 7)
      drawRoo(c, x - 4, top, place === 1 ? size * 1.2 : size * 0.88, racer.runner, wrap(time / (place === 1 ? 480 : 760) + place / 3, 1), place === 1 ? 0.32 : 0.12)
    }
  }

  function tag(c: CanvasRenderingContext2D, x: number, y: number, text: string, mine: boolean) {
    c.font = '900 11px -apple-system, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const width = c.measureText(text).width + 12
    c.fillStyle = mine ? '#ffe927' : 'rgba(0,0,0,.55)'
    c.beginPath()
    c.roundRect(x - width / 2, y - 8, width, 16, 8)
    c.fill()
    c.fillStyle = mine ? '#000' : '#fff'
    c.fillText(text, x, y + 0.5)
  }

  return {
    draw(c: CanvasRenderingContext2D, w: number, height: number, view: View) {
      const { mode, racers, time, hype, slow } = view
      const dt = Math.min(0.05, Math.max(0, (time - last) / 1000))
      last = time
      if (mode === 'podium') return podium(c, w, height, view, dt)
      rockets = []

      const horizon = Math.max(84, height * 0.25)
      const front = Math.max(0, ...racers.map((r) => r.progress))
      const pack = racers.map((r) => r.progress).filter((p) => p > front - 0.16)
      const back = Math.min(front, ...pack)
      const wantedZoom = Math.max(3 * w, Math.min((slow ? 9 : 7) * w, (w * 0.56) / Math.max(0.001, front - back)))
      const wanted = Math.min(1.01, (front + back) / 2)
      if (!zoom || camera > wanted + 0.3 || wanted > camera + 0.3) {
        zoom = wantedZoom
        camera = wanted
      }
      zoom += (wantedZoom - zoom) * (1 - Math.exp(-dt * 1.8))
      camera += (wanted - camera) * (1 - Math.exp(-dt * 7))
      const xOf = (progress: number) => w * 0.47 + (progress - camera) * zoom
      const moved = camera * 7 * w

      sky(c, w, horizon, time, moved, hype)

      // Fence, with signs that rush by
      c.fillStyle = '#fff'
      c.fillRect(0, horizon - 3, w, 20)
      c.fillStyle = '#ff6161'
      c.fillRect(0, horizon + 13, w, 4)
      c.font = '13px tusker-7600, Impact, sans-serif'
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillStyle = '#000'
      for (let i = 0; i < w / 170 + 2; i++) {
        c.fillText('BONGAROO DERBY   ★', i * 170 - wrap(moved, 170), horizon + 6)
      }

      const top = horizon + 17
      const lane = (height - top) / Math.max(1, racers.length)
      const stripe = 0.02
      for (let k = Math.floor((camera - (w * 0.5) / zoom) / stripe); xOf(k * stripe) < w; k++) {
        c.fillStyle = wrap(k, 2) ? '#3fa98a' : '#37997d'
        c.fillRect(xOf(k * stripe), top, zoom * stripe + 1, height - top)
      }
      c.fillStyle = 'rgba(255,255,255,.28)'
      for (let i = 1; i < racers.length; i++) c.fillRect(0, top + i * lane, w, 2)

      const line = (at: number) => {
        const x = xOf(at)
        if (x < -30 || x > w + 30) return
        for (let y = 0; y * 9 < height - top; y++) {
          for (let k = 0; k < 2; k++) {
            c.fillStyle = (y + k) % 2 ? '#fff' : '#000'
            c.fillRect(x + k * 9, top + y * 9, 9, 9)
          }
        }
      }
      line(1)
      if (camera < 0.2) {
        c.fillStyle = '#fff'
        c.fillRect(xOf(0) + 24, top, 5, height - top)
      }

      dust = dust.filter((d) => (d.age += dt) < 0.5)
      for (const d of dust) {
        c.globalAlpha = 0.4 * (1 - d.age / 0.5)
        c.fillStyle = '#e8dcae'
        c.beginPath()
        c.arc(d.x - d.age * 90, d.y - d.age * 14, d.size * (0.6 + d.age * 2), 0, Math.PI * 2)
        c.fill()
      }
      c.globalAlpha = 1

      const size = Math.min(62, lane * 1.35)
      const tags: (() => void)[] = []
      racers.forEach((racer, i) => {
        const x = xOf(racer.progress)
        const y = top + (i + 0.86) * lane
        const running = mode === 'race'
        // One hop covers the same ground for everyone, so faster means more hops.
        const hop = running ? wrap(racer.progress * 74 + i * 0.37, 1) : wrap(time / 620 + i * 0.29, 1)
        if (racer.mine) {
          c.fillStyle = 'rgba(255,233,39,.32)'
          c.fillRect(0, top + i * lane, w, lane)
        }
        if (x < -20) {
          tag(c, 34, y - lane * 0.35, `◀ ${racer.runner.name}`, racer.mine)
          return
        }
        if (running && !calm && hop < 0.12 && Math.random() < 0.5) dust.push({ x: x - 8, y: y - 2, age: 0, size: 4 + Math.random() * 4 })
        drawRoo(c, x, y, size, racer.runner, hop, running ? 0.4 : 0.1)
        const text = racer.mine ? `${racer.runner.name} ★` : racer.runner.name
        tags.push(() => tag(c, Math.max(34, x - size * 0.95), y - lane * 0.3, text, racer.mine))
      })
      // Names go on last, so nobody runs in front of them.
      for (const draw of tags) draw()

      if (hype > 0.6 && mode === 'race' && !calm) {
        c.fillStyle = '#fff'
        for (let i = 0; i < 9; i++) {
          c.globalAlpha = 0.16
          c.fillRect(wrap(i * 173 - time * (slow ? 0.4 : 1.3), w + 240) - 120, top + wrap(i * 61, height - top), 110, 3)
        }
        c.globalAlpha = 1
      }
      if (slow) {
        const edge = c.createRadialGradient(w / 2, height / 2, height * 0.3, w / 2, height / 2, height * 0.75)
        edge.addColorStop(0, 'rgba(0,0,0,0)')
        edge.addColorStop(1, 'rgba(0,0,0,.6)')
        c.fillStyle = edge
        c.fillRect(0, 0, w, height)
      }

      if (mode === 'race') {
        c.fillStyle = 'rgba(0,0,0,.5)'
        c.beginPath()
        c.roundRect(12, 12, w - 24, 12, 6)
        c.fill()
        for (const racer of [...racers].sort((a, b) => Number(a.mine) - Number(b.mine))) {
          c.beginPath()
          c.arc(20 + Math.min(1, racer.progress) * (w - 40), 18, racer.mine ? 9 : 6, 0, Math.PI * 2)
          c.fillStyle = racer.runner.color
          c.fill()
          c.lineWidth = racer.mine ? 3 : 2
          c.strokeStyle = racer.mine ? '#ffe927' : '#000'
          c.stroke()
        }
      }
    },
  }
}
