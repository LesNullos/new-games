<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useClub, type Ticket } from '../shared/club'
import BetPicker from '../shared/BetPicker.vue'
import ConfettiLayer from '../shared/ConfettiLayer.vue'
import { isCalm, shake, vPop } from '../shared/fx'
import GameError from '../shared/GameError.vue'
import ClubSide from '../shared/ClubSide.vue'
import GameHeader from '../shared/GameHeader.vue'
import { createSound } from '../shared/sound'
import { game, type Drop, type PlinkoApi } from './game'
import { BETS, ROWS, SLOTS, slotOf } from './rules'
import { createScene, layout, slotColor } from './scene'

const HOW_TO = [
  'Pick a bet and drop a ball.',
  'Where it lands multiplies your bet. The edges pay 30x.',
  'Drop up to 12 at once, or let Auto drop 25 for you.',
]
const props = defineProps<{ api: PlinkoApi }>()
/** For the site's own haptics. */
const emit = defineEmits<{ feel: [kind: 'light' | 'success' | 'error'] }>()

interface Ball {
  bet: number
  color: string
  drop?: Drop
  ticket?: Ticket
  /** Which bounce it's on, and how far through it. */
  hop: number
  t: number
  x: number
  y: number
  squash: number
  trail: { x: number; y: number }[]
}

const MAX_BALLS = 12
const AUTO_DROPS = 25
const AUTO_MS = 450
const COLORS = ['#ffe927', '#ff9cdd', '#8fe8ff', '#7dffb0', '#ffa24b']

const bet = ref(BETS[0]!)
const inPlay = ref(0)
/** Automatic drops left. */
const auto = ref(0)
/** Up or down since the page opened: bets come off at the drop, winnings go on at the landing. */
const tally = ref(0)
const big = ref<{ key: number; text: string }>()
/** The last slots hit, newest first. */
const recent = ref<{ key: number; slot: number }[]>([])
const error = ref('')
const box = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const confetti = ref<InstanceType<typeof ConfettiLayer>>()

const club = useClub()
const scene = createScene(isCalm())
const sound = createSound()
let balls: Ball[] = []
let floats: { x: number; y: number; age: number; won: number; up: boolean }[] = []
let landings = 0
let frame = 0
let last = 0
let dropped = 0
let bigTimer = 0
let nextAuto = 0

function toggleAuto() {
  auto.value = auto.value ? 0 : AUTO_DROPS
  nextAuto = 0
}

/** Don't spend coins for someone who isn't looking. */
function onHide() {
  if (document.hidden) auto.value = 0
}

async function drop() {
  if (balls.length >= MAX_BALLS) return
  sound.unlock()
  error.value = club?.refuse(bet.value) ?? ''
  if (error.value) {
    auto.value = 0
    return emit('feel', 'error')
  }
  const ball: Ball = { bet: bet.value, ticket: club?.play(game.title, bet.value), color: COLORS[dropped++ % COLORS.length]!, hop: 0, t: 0, x: 0, y: 0, squash: 0, trail: [] }
  balls.push(ball)
  tally.value -= ball.bet
  inPlay.value = balls.length
  sound.tone(260, 420, 0.1)
  emit('feel', 'light')
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const ask = () => props.api.drop(id, ball.bet)
  try {
    // The same id again can't be charged twice, so one quiet retry is safe.
    ball.drop = await ask().catch(() => new Promise((done) => setTimeout(done, 400)).then(ask))
  } catch (e) {
    error.value = (e as Error).message
    auto.value = 0
    tally.value += ball.bet
    ball.ticket?.cancel()
    balls = balls.filter((b) => b !== ball)
    inPlay.value = balls.length
  }
}

function land(ball: Ball, x: number, y: number) {
  const slot = slotOf(ball.drop!.path)
  const pays = SLOTS[slot]!
  const won = ball.drop!.won
  const net = won - ball.bet
  tally.value += won
  ball.ticket?.win(won)
  ball.ticket?.done()
  scene.hitSlot(slot)
  recent.value = [{ key: ++landings, slot }, ...recent.value].slice(0, 6)
  floats.push({ x, y: y - 26, age: 0, won, up: net > 0 })
  if (pays >= 6) {
    big.value = { key: dropped + Math.random(), text: `${pays}x!` }
    clearTimeout(bigTimer)
    bigTimer = window.setTimeout(() => (big.value = undefined), 1500)
    confetti.value?.burst(x / box.value!.clientWidth, y / box.value!.clientHeight, pays >= 30 ? 220 : 110)
    shake(box.value, pays >= 30 ? 16 : 9)
    sound.win(pays >= 30)
    emit('feel', 'success')
  } else if (net > 0) {
    confetti.value?.burst(x / box.value!.clientWidth, y / box.value!.clientHeight, 18)
    sound.tone(660, 990, 0.18, 0.14)
    emit('feel', 'success')
  } else {
    sound.tone(190, 120, 0.15, 0.12)
  }
}

function draw(now: number) {
  frame = requestAnimationFrame(draw)
  const dt = Math.min(50, Math.max(0, now - last))
  last = now
  if (auto.value && now >= nextAuto && balls.length < MAX_BALLS) {
    nextAuto = now + AUTO_MS
    auto.value--
    void drop()
  }
  const el = canvas.value
  const c = el?.getContext('2d')
  if (!el || !c) return
  const width = el.clientWidth
  const height = el.clientHeight
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  if (el.width !== Math.round(width * ratio) || el.height !== Math.round(height * ratio)) {
    el.width = Math.round(width * ratio)
    el.height = Math.round(height * ratio)
  }
  c.setTransform(ratio, 0, 0, ratio, 0, 0)

  const { mouth, spot } = layout(width, height)
  const landed: [Ball, number, number][] = []
  for (const ball of balls) {
    const path = ball.drop?.path
    ball.squash = Math.max(0, ball.squash - dt / 110)
    if (!path) {
      ball.x = mouth.x
      ball.y = mouth.y + Math.sin(now / 90) * 2
      continue
    }
    const count = (n: number) => path.slice(0, n).filter(Boolean).length
    if (ball.hop === 0 && ball.t === 0) scene.release()
    const rights = count(Math.max(0, ball.hop - 1))
    const outside = Math.max(rights, ball.hop - 1 - rights)
    // Close to a big slot: slow down and let them sweat.
    const tense = ball.hop >= ROWS - 1 && outside >= ball.hop - 2 && !isCalm()
    ball.t += dt / (tense ? 330 : 150)
    while (ball.t >= 1 && ball.hop <= ROWS) {
      ball.t -= 1
      if (ball.hop < ROWS) {
        scene.hitPeg(ball.hop, count(ball.hop), ball.color)
        ball.squash = 1
        sound.tick(ball.hop, 0.05)
      }
      ball.hop++
    }
    if (ball.hop > ROWS) {
      const end = spot(ROWS, slotOf(path))
      landed.push([ball, end.x, end.y])
      continue
    }
    const from = ball.hop === 0 ? mouth : spot(ball.hop - 1, count(ball.hop - 1))
    const to = spot(ball.hop, count(ball.hop))
    const bounce = ball.hop === 0 ? ball.t ** 2 : 1.9 * ball.t ** 2 - 0.9 * ball.t
    ball.x = from.x + (to.x - from.x) * ball.t
    ball.y = from.y + (to.y - from.y) * bounce
    ball.trail.push({ x: ball.x, y: ball.y })
    if (ball.trail.length > 12) ball.trail.shift()
  }
  if (landed.length) {
    balls = balls.filter((b) => !landed.some(([done]) => done === b))
    inPlay.value = balls.length
    for (const [ball, x, y] of landed) land(ball, x, y)
  }
  scene.draw(c, width, height, ratio, now, balls)

  floats = floats.filter((f) => (f.age += dt / 900) < 1)
  c.textAlign = 'center'
  c.strokeStyle = '#000'
  c.lineJoin = 'round'
  c.font = '900 20px -apple-system, sans-serif'
  c.lineWidth = 5
  for (const f of floats) {
    const text = `+${f.won}`
    const x = Math.max(28, Math.min(width - 28, f.x))
    c.globalAlpha = Math.min(1, (1 - f.age) * 2)
    c.strokeText(text, x, f.y - f.age * 46)
    // Green only when the ball made a profit.
    c.fillStyle = f.up ? '#5fd0b4' : '#d5dce4'
    c.fillText(text, x, f.y - f.age * 46)
  }
  c.globalAlpha = 1
}

onMounted(() => {
  frame = requestAnimationFrame(draw)
  document.addEventListener('visibilitychange', onHide)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  clearTimeout(bigTimer)
  document.removeEventListener('visibilitychange', onHide)
  for (const ball of balls) ball.ticket?.leave()
  sound.close()
})
</script>

<template>
  <div
    class="flex h-svh touch-manipulation lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:grid-rows-[auto_auto_minmax(0,1fr)_auto] [&_button]:cursor-pointer pb-[env(safe-area-inset-bottom)] flex-col overflow-hidden bg-white select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]"
  >
    <GameHeader :sound="sound" :game="game" :how-to="HOW_TO">
      <slot name="header"><h1 class="py-2 text-center font-tusker-7600 text-3xl uppercase">Plinko</h1></slot>
    </GameHeader>
    <ClubSide keys="Space to drop a ball" />
    <div ref="box" class="relative min-h-0 flex-1 overflow-hidden border-y-[3px] border-black lg:col-start-1 lg:row-span-full lg:row-start-1 lg:border-y-0 lg:border-r-[3px] bg-[#160a3d]">
      <canvas ref="canvas" class="absolute inset-0 block h-full w-full" role="img" aria-label="Plinko board"></canvas>
      <p
        class="absolute top-2 left-2 rounded-full border-[3px] border-black px-3 text-lg font-black tabular-nums"
        :class="tally > 0 ? 'bg-greeny' : tally < 0 ? 'bg-reddy' : 'invisible'"
        aria-label="Up or down so far"
      >
        {{ tally > 0 ? `+${tally}` : tally }}
      </p>
      <TransitionGroup
        tag="ol"
        class="pointer-events-none absolute top-2 right-2 flex w-11 flex-col gap-1"
        enter-from-class="-translate-y-3 scale-50 opacity-0"
        enter-active-class="transition duration-200"
        move-class="transition duration-200"
        aria-label="Last drops"
      >
        <li
          v-for="hit in recent"
          :key="hit.key"
          class="rounded-lg border-2 border-black text-center text-xs font-black"
          :style="{ background: slotColor(hit.slot) }"
        >
          {{ SLOTS[hit.slot] }}x
        </li>
      </TransitionGroup>
      <p v-if="big" :key="big.key" class="pointer-events-none absolute inset-x-0 top-1/3 z-30 text-center" aria-live="polite">
        <span v-pop="big.key" class="inline-block font-tusker-7600 text-yellowy [-webkit-text-stroke:12px_#000] [paint-order:stroke_fill]" :class="big.text.length > 3 ? 'text-[9rem]' : 'text-[7rem]'">{{ big.text }}</span>
      </p>
      <ConfettiLayer ref="confetti" />
    </div>

    <div class="relative mx-auto flex w-full max-w-sm lg:col-start-2 lg:row-start-4 shrink-0 flex-col gap-3 p-4 text-center">
      <GameError :text="error" />
      <BetPicker v-model="bet" :bets="BETS" />
      <div class="flex h-20 gap-2">
        <button
          type="button"
          class="w-18 shrink-0 rounded-2xl border-[3px] border-black leading-tight font-black shadow-cartoon active:translate-y-0.5"
          :class="auto ? 'bg-reddy' : 'bg-white'"
          :aria-pressed="auto > 0"
          @click="toggleAuto"
        >
          <template v-if="auto"><span class="block text-2xl tabular-nums">{{ auto }}</span><span class="text-xs">Stop auto</span></template>
          <template v-else>Auto<span class="block text-xs">{{ AUTO_DROPS }} drops</span></template>
        </button>
        <button
          type="button"
          class="h-20 min-w-0 flex-1 rounded-2xl border-[3px] border-black bg-yellowy font-tusker-7600 text-4xl uppercase shadow-cartoon active:translate-y-0.5 disabled:opacity-50"
          :disabled="inPlay >= MAX_BALLS"
          data-key="Space"
          @click="drop"
        >
          Drop {{ bet }}
        </button>
      </div>
    </div>
  </div>
</template>
