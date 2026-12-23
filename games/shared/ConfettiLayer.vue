<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { isCalm } from './fx'

// Put it last inside a `relative` box, and call `burst`.
const canvas = ref<HTMLCanvasElement>()
const COLORS = ['#ff9cdd', '#5fd0b4', '#ffe927', '#70acfe', '#ffa24b', '#ffffff']

let bits: { x: number; y: number; vx: number; vy: number; turn: number; age: number; life: number; size: number; color: string }[] = []
let frame = 0
let last = 0

/** `x` and `y` go from 0 to 1 across the box. */
function burst(x = 0.5, y = 0.5, count = 80, colors = COLORS) {
  const el = canvas.value
  if (!el || isCalm()) return
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2
    const speed = (0.25 + Math.random() * 0.75) * (260 + count * 3)
    bits.push({
      x: x * el.clientWidth,
      y: y * el.clientHeight,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 160,
      turn: Math.random() * 6,
      age: 0,
      life: 0.9 + Math.random() * 0.8,
      size: 5 + Math.random() * 7,
      color: colors[i % colors.length]!,
    })
  }
  bits = bits.slice(-400)
  if (!frame) {
    last = performance.now()
    frame = requestAnimationFrame(draw)
  }
}

function draw(now: number) {
  const el = canvas.value
  const c = el?.getContext('2d')
  if (!el || !c) return
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
  last = now
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  const width = Math.round(el.clientWidth * ratio)
  const height = Math.round(el.clientHeight * ratio)
  // Resizing makes a whole new canvas, which is slow on iPhones: only when needed.
  if (el.width !== width || el.height !== height) {
    el.width = width
    el.height = height
  }
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  c.clearRect(0, 0, el.clientWidth, el.clientHeight)
  bits = bits.filter((b) => (b.age += dt) < b.life)
  for (const b of bits) {
    b.vx *= Math.exp(-dt * 1.8)
    b.vy = b.vy * Math.exp(-dt * 1.2) + 620 * dt
    b.x += b.vx * dt
    b.y += b.vy * dt
    c.save()
    c.translate(b.x, b.y)
    c.rotate(b.turn + b.age * 7)
    c.scale(1, Math.cos(b.age * 11 + b.turn))
    c.globalAlpha = Math.min(1, (b.life - b.age) * 3)
    c.fillStyle = b.color
    c.fillRect(-b.size / 2, -b.size / 2, b.size, b.size)
    c.restore()
  }
  frame = bits.length ? requestAnimationFrame(draw) : 0
}

onBeforeUnmount(() => cancelAnimationFrame(frame))
defineExpose({ burst })
</script>

<template>
  <canvas ref="canvas" class="pointer-events-none absolute inset-0 z-20 h-full w-full" aria-hidden="true"></canvas>
</template>
