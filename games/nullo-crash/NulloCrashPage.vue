<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useClub } from '../shared/club'
import BetPicker from '../shared/BetPicker.vue'
import { vPop } from '../shared/fx'
import GameError from '../shared/GameError.vue'
import ClubSide from '../shared/ClubSide.vue'
import GameHeader from '../shared/GameHeader.vue'
import { createSound } from '../shared/sound'
import { game, type CrashApi, type CrashState } from './game'
import { AUTOS, BETS, CHEER_MS, CHEERS, climbAt, MAX, multiplierAt, timeTo } from './rules'
import { createScene } from './scene'

const HOW_TO = [
  'Bet before takeoff. Everyone rides the same flight.',
  'The higher Peep flies, the more your bet is worth.',
  'Cash out before he falls, or lose your bet. Auto does it for you.',
]
const props = defineProps<{ api: CrashApi; /** A square picture of Peep. */ peep?: string }>()
/** For the site's own haptics. */
const emit = defineEmits<{ feel: [kind: 'light' | 'success' | 'error'] }>()

const MILESTONES = [1.5, 2, 3, 5, 7.5, 10, 15, 20, 30, 40]
const CALLS: Record<number, string> = {
  2: 'Double!',
  3: 'Triple!',
  5: 'Outer space!',
  10: 'To the moon!',
  20: 'Mars!',
  30: 'Unreal!',
  40: 'Legendary!',
}

const data = ref<CrashState>()
const phase = ref<'loading' | 'betting' | 'flying' | 'crashed'>('loading')
const amount = ref(BETS[0]!)
/** Cash out by itself at this height, or 0 for never. */
const auto = ref(0)
/** The big number: the same on every phone. */
const shown = ref(1)
const seconds = ref(0)
const counted = ref(0)
const pulse = ref(0)
const busy = ref(false)
/** A bet waiting for the next flight. */
const queued = ref(0)
/** Ignores taps for a moment, so a frantic "Cash out" can't place the next bet. */
const resting = ref(false)
/** Emojis on their way up. */
const floats = ref<{ key: number; emoji: string; name: string; left: number }[]>([])
const callout = ref<{ key: number; text: string }>()
const error = ref('')
const canvas = ref<HTMLCanvasElement>()

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const club = useClub()
const scene = createScene(calm)
const sound = createSound()

/** Server clock minus ours. It drifts to `target` so the climb never jumps. */
let ahead = 0
let target = 0
let bestTrip = Infinity
let climb = 0
let passed = 0
let fellAt = 0
let shownAtFall = 1
let wonAt = 0
let wonRound = 0
let nextBeat = 0
let lastSecond = 0
let restTimer = 0
let callTimer = 0
let calls = 0
let floated = 0
let cheeredAt = -Infinity
let lastCheer: number | undefined
let last = 0
let frame = 0
let timer = 0
let loading = false
let lastLoad = 0
let loadFailed = false
let picture: HTMLImageElement | undefined

const mine = computed(() => data.value?.players.find((p) => p.mine))
const riding = computed(() => phase.value === 'flying' && !!mine.value && mine.value.cashedAt === undefined)

const badge = computed(() => {
  if (phase.value === 'crashed') return 'bg-reddy'
  if (shown.value >= 10) return 'bg-pinky'
  if (shown.value >= 5) return 'bg-orangey'
  return shown.value >= 2 ? 'bg-yellowy' : 'bg-white'
})
const size = computed(() => (calm ? 1 : 1 + Math.min(0.3, Math.log(shown.value) * 0.13) + pulse.value * 0.22))

function shout(text: string) {
  callout.value = { key: ++calls, text }
  clearTimeout(callTimer)
  callTimer = window.setTimeout(() => (callout.value = undefined), 1300)
}

function float(emoji: string, name: string) {
  floats.value = [...floats.value, { key: ++floated, emoji, name, left: 8 + Math.random() * 55 }].slice(-12)
}
/** Sends an emoji up the sky, then takes it away. */
const vFloat = {
  mounted(el: HTMLElement, { value }: { value: number }) {
    const up = calm ? 0 : -el.parentElement!.clientHeight * 0.6
    const flight = el.animate(
      [
        { transform: `scale(${calm ? 1 : 0.4})`, opacity: 0 },
        { transform: `translateY(${up * 0.15}px) scale(1.15)`, opacity: 1, offset: 0.12 },
        { transform: `translateY(${up * 0.75}px)`, opacity: 1, offset: 0.75 },
        { transform: `translateY(${up}px)`, opacity: 0 },
      ],
      { duration: 2400, easing: 'linear', fill: 'both' },
    )
    flight.onfinish = () => (floats.value = floats.value.filter((f) => f.key !== value))
  },
}
function cheer(emoji: string) {
  const now = performance.now()
  // A little longer than the server's wait, so what you see is what they see
  if (now - cheeredAt < CHEER_MS + 100) return
  cheeredAt = now
  sound.unlock()
  sound.tone(520, 900, 0.08, 0.06)
  emit('feel', 'light')
  float(emoji, 'You')
  void props.api.cheer(emoji).catch(() => {})
}

function rest() {
  resting.value = true
  clearTimeout(restTimer)
  restTimer = window.setTimeout(() => (resting.value = false), 900)
}

function receive(state: CrashState, sent: number) {
  const before = data.value
  // Answers can overtake each other: never go back in time.
  if (before && state.serverNow < before.serverNow) return
  const got = performance.now()
  bestTrip *= 1.05
  // The fastest answer has the most trustworthy clock.
  if (got - sent <= bestTrip) {
    bestTrip = got - sent
    target = state.serverNow - (sent + got) / 2
    if (!before || Math.abs(target - ahead) > 1000) ahead = target
  }
  data.value = state
  for (const { id, emoji, name, mine: own } of state.cheers) {
    if (lastCheer === undefined || own || id <= lastCheer) continue
    float(emoji, name)
    sound.tone(420, 700, 0.06, 0.03)
  }
  lastCheer = Math.max(lastCheer ?? 0, ...state.cheers.map((x) => x.id))

  const fresh = before?.round !== state.round
  if (fresh) {
    scene.reset()
    error.value = ''
    const height = multiplierAt(got + ahead - state.startAt)
    passed = MILESTONES.filter((m) => m <= height).length
  }
  if (before && !fresh) {
    state.players.forEach((player, i) => {
      if (player.mine || player.cashedAt === undefined || before.players[i]?.cashedAt !== undefined) return
      scene.jump(player.name, `+${player.won}`)
      sound.tone(700, 1000, 0.1, 0.06)
    })
  }
  if (state.crashedAt !== undefined && (fresh || before?.crashedAt === undefined)) {
    fellAt = got
    shownAtFall = fresh ? state.crashedAt : shown.value
    climb = Math.log(state.crashedAt)
    if (before && !document.hidden) {
      scene.crash()
      sound.lose()
      rest()
      callout.value = undefined
      if (mine.value?.cashedAt !== undefined) {
        const spare = timeTo(state.crashedAt) - timeTo(mine.value.cashedAt)
        if (spare < 1000) {
          shout(`${(Math.max(10, spare) / 1000).toFixed(2)}s to spare!`)
          scene.win()
          sound.win()
        }
        emit('feel', 'light')
      } else if (mine.value) {
        emit('feel', 'error')
      }
    }
  }
  if (mine.value?.cashedAt !== undefined && wonRound !== state.round) {
    wonRound = state.round
    wonAt = got
    rest()
    pulse.value = 1
    scene.win()
    sound.win(mine.value.cashedAt >= 5)
    emit('feel', 'success')
    void club?.refresh()
  }
}

async function load() {
  if (loading || document.hidden) return
  loading = true
  lastLoad = performance.now()
  try {
    const sent = performance.now()
    receive(await props.api.state(), sent)
    if (loadFailed) error.value = ''
    loadFailed = false
  } catch (e) {
    loadFailed = true
    error.value = (e as Error).message
  } finally {
    loading = false
  }
}

async function act(call: (round: number) => Promise<CrashState>) {
  if (busy.value || !data.value) return
  sound.unlock()
  busy.value = true
  error.value = ''
  loadFailed = false
  emit('feel', 'light')
  try {
    const sent = performance.now()
    receive(await call(data.value.round), sent)
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
    void club?.refresh()
  }
}
function placeBet() {
  if (resting.value) return
  if (!queued.value) {
    error.value = club?.refuse(amount.value) ?? ''
    if (error.value) return emit('feel', 'error')
  }
  sound.unlock()
  if (phase.value === 'betting') {
    const coins = amount.value
    void act((round) => props.api.bet(round, coins, auto.value || undefined))
  } else {
    queued.value = queued.value ? 0 : amount.value
    sound.tone(330, queued.value ? 620 : 220, 0.1)
    emit('feel', 'light')
  }
}
function pickAmount(coins: number) {
  amount.value = coins
  if (queued.value) queued.value = coins
}
function cashOut() {
  if (riding.value) void act((round) => props.api.cashOut(round))
}

function advance(now: number, dt: number) {
  const d = data.value
  if (!d) return
  // At most 5% faster or slower than real time.
  ahead += Math.max(-dt * 0.05, Math.min(dt * 0.05, target - ahead))
  const ms = now + ahead - d.startAt
  if (d.crashedAt !== undefined) {
    phase.value = 'crashed'
    // The news arrives a moment late, so glide to the true number instead of snapping.
    shown.value = shownAtFall + (d.crashedAt - shownAtFall) * Math.min(1, Math.max(0, (now - fellAt) / 220))
  } else if (ms < 0) {
    phase.value = 'betting'
    if (queued.value && !mine.value && !busy.value) {
      const coins = queued.value
      queued.value = 0
      void act((round) => props.api.bet(round, coins, auto.value || undefined))
    }
    shown.value = 1
    climb = 0
    seconds.value = Math.ceil(-ms / 1000)
    if (seconds.value !== lastSecond) {
      lastSecond = seconds.value
      if (lastSecond <= 3) {
        sound.tone(440, 440, 0.12, 0.14)
        if (mine.value) emit('feel', 'light')
      }
    }
  } else {
    if (phase.value === 'betting') {
      lastSecond = 0
      shout('Liftoff!')
      scene.milestone()
      sound.tone(120, 880, 0.5, 0.16)
    }
    phase.value = 'flying'
    climb = climbAt(ms)
    shown.value = multiplierAt(ms)
    sound.hum(110 * Math.exp(climb * 0.6), 0.05 + Math.min(0.05, climb * 0.02))
    if (riding.value && now > nextBeat) {
      nextBeat = now + Math.max(300, 950 - climb * 260)
      sound.heartbeat()
      emit('feel', 'light')
    }
    if (shown.value >= (MILESTONES[passed] ?? Infinity)) {
      pulse.value = 1
      const text = CALLS[MILESTONES[passed]!]
      if (text) shout(text)
      scene.milestone()
      sound.tick(3 + passed++, 0.12)
      if (riding.value) emit('feel', 'light')
    }
  }
  if (mine.value?.won !== undefined) {
    counted.value = Math.round(mine.value.won * (1 - (1 - Math.min(1, Math.max(0, now - wonAt) / 700)) ** 3))
  }
}

function draw(now: number) {
  frame = requestAnimationFrame(draw)
  const dt = Math.min(100, Math.max(0, now - last))
  last = now
  pulse.value = pulse.value < 0.01 ? 0 : pulse.value * Math.exp(-dt / 130)
  advance(now, dt)
  const el = canvas.value
  const c = el?.getContext('2d')
  if (!el || !c) return
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  const width = Math.round(el.clientWidth * ratio)
  const height = Math.round(el.clientHeight * ratio)
  if (el.width !== width || el.height !== height) {
    el.width = width
    el.height = height
  }
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  const pose = phase.value === 'flying' || phase.value === 'crashed' ? phase.value : 'ground'
  scene.draw(c, el.clientWidth, el.clientHeight, { phase: pose, climb, time: now, picture })
}

function poll() {
  const waited = performance.now() - lastLoad
  if (waited >= (phase.value === 'flying' ? 240 : phase.value === 'crashed' ? 400 : 1000)) void load()
}

function onVisibility() {
  if (document.hidden) {
    sound.hush()
    // Don't bet for someone who isn't looking.
    queued.value = 0
  } else void load()
}

onMounted(() => {
  if (props.peep) {
    picture = new Image()
    picture.src = props.peep
  }
  void load()
  frame = requestAnimationFrame(draw)
  timer = window.setInterval(poll, 60)
  document.addEventListener('visibilitychange', onVisibility)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  clearInterval(timer)
  clearTimeout(restTimer)
  clearTimeout(callTimer)
  document.removeEventListener('visibilitychange', onVisibility)
  sound.close()
})
</script>

<template>
  <div
    class="flex h-svh touch-manipulation lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:grid-rows-[auto_auto_minmax(0,1fr)_auto] [&_button]:cursor-pointer pb-[env(safe-area-inset-bottom)] flex-col overflow-hidden bg-white select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]"
  >
    <GameHeader :sound="sound" :game="game" :how-to="HOW_TO">
      <slot name="header"><h1 class="py-2 text-center font-tusker-7600 text-3xl uppercase">Nullo Crash</h1></slot>
    </GameHeader>
    <ClubSide keys="Space to bet and to cash out" />

    <ul class="flex h-13 shrink-0 lg:col-start-2 lg:row-start-2 items-center gap-1.5 overflow-x-auto px-2 pb-2" aria-label="Who's in">
      <li v-if="!data?.players.length" class="w-full text-center text-sm font-bold text-black/60">Nobody's in yet</li>
      <li
        v-for="(player, i) in data?.players"
        :key="i"
        class="shrink-0 rounded-xl border-[3px] border-black px-2 text-center text-xs leading-tight font-bold transition-colors"
        :class="player.cashedAt !== undefined ? 'bg-greeny' : phase === 'crashed' ? 'bg-reddy' : 'bg-white'"
      >
        {{ player.mine ? 'You' : player.name }}<br />
        {{ player.cashedAt !== undefined ? `${player.cashedAt.toFixed(2)}x +${player.won}` : phase === 'crashed' ? `-${player.bet}` : player.bet }}
      </li>
    </ul>

    <div class="relative min-h-0 flex-1 overflow-hidden border-y-[3px] border-black lg:col-start-1 lg:row-span-full lg:row-start-1 lg:border-y-0 lg:border-r-[3px]">
      <canvas ref="canvas" class="absolute inset-0 block h-full w-full" role="img" aria-label="Peep flying"></canvas>
      <div class="pointer-events-none absolute inset-x-0 top-6 text-center">
        <template v-if="phase === 'betting'">
          <p class="font-tusker-7600 text-3xl uppercase">Takeoff in</p>
          <p v-pop="seconds" class="font-tusker-7600 text-8xl" :class="seconds <= 3 && 'text-yellowy [-webkit-text-stroke:5px_#000] [paint-order:stroke_fill]'">{{ seconds }}</p>
        </template>
        <span
          v-else-if="phase !== 'loading'"
          data-multiplier
          class="inline-block min-w-40 rounded-2xl border-[3px] border-black px-4 pt-1 font-tusker-7600 text-5xl lg:text-7xl tabular-nums shadow-cartoon transition-colors duration-300 will-change-transform"
          :class="badge"
          :style="{ transform: `scale(${size})` }"
          >{{ shown.toFixed(2) }}x</span
        >
        <p
          v-if="phase === 'crashed'"
          class="mx-auto mt-5 w-fit rounded-full border-[3px] border-black bg-white px-4 py-1 text-xl font-black shadow-cartoon"
        >
          {{ data?.crashedAt === MAX ? 'Peep made it to the top!' : 'Peep fell!' }}
        </p>
        <p v-if="callout" :key="callout.key" class="mt-5" aria-live="polite">
          <span v-pop="callout.key" class="inline-block rounded-2xl border-[3px] border-black bg-yellowy px-4 pt-1 font-tusker-7600 text-3xl uppercase shadow-cartoon">{{ callout.text }}</span>
        </p>
      </div>
      <div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <span v-for="f in floats" :key="f.key" v-float="f.key" class="absolute bottom-10 flex flex-col items-center" :style="{ left: `${f.left}%` }">
          <span class="text-4xl leading-none">{{ f.emoji }}</span>
          <span class="rounded-full border-2 border-black bg-white px-1.5 text-xs font-black">{{ f.name }}</span>
        </span>
      </div>
      <div v-if="phase !== 'loading'" class="absolute right-2 bottom-2 flex flex-col gap-1" role="group" aria-label="React to the flight">
        <button
          v-for="emoji in CHEERS"
          :key="emoji"
          type="button"
          class="size-11 rounded-full border-[3px] border-black bg-white text-xl leading-none active:scale-90"
          :aria-label="`React ${emoji}`"
          @click="cheer(emoji)"
        >
          {{ emoji }}
        </button>
      </div>
      <ol class="pointer-events-none absolute bottom-3 left-2 flex gap-1" aria-label="Last rounds">
        <li
          v-for="(fall, i) in data?.history.slice(0, 4)"
          :key="i"
          class="rounded-full border-2 border-black px-1.5 text-xs font-black"
          :class="fall >= 2 ? 'bg-greeny' : 'bg-white'"
        >
          {{ fall.toFixed(2) }}x
        </li>
      </ol>
    </div>

    <div class="relative mx-auto flex h-56 w-full max-w-sm lg:col-start-2 lg:row-start-4 shrink-0 flex-col justify-center gap-2 px-4 py-3 text-center">
      <GameError :text="error" />
      <button
        v-if="riding"
        type="button"
        class="min-h-0 w-full flex-1 touch-none rounded-2xl border-[3px] border-black font-tusker-7600 uppercase shadow-cartoon transition-colors duration-300 active:translate-y-0.5"
        :class="shown >= 10 ? 'bg-pinky' : shown >= 5 ? 'bg-orangey' : shown >= 2 ? 'bg-yellowy' : 'bg-greeny'"
        :disabled="busy"
        @pointerdown.prevent="cashOut"
        data-key="Space"
          @click="cashOut"
      >
        <span class="block text-2xl">{{ busy ? 'Cashing out…' : mine!.auto ? `Cash out (auto ${mine!.auto}x)` : 'Cash out' }}</span>
        <span v-pop="Math.floor(shown)" class="block text-6xl tabular-nums">{{ Math.floor(mine!.bet * shown + 1e-9) }}</span>
      </button>
      <template v-else-if="mine && phase === 'betting'">
        <p v-pop="mine.bet" class="font-tusker-7600 text-4xl uppercase">You're in for {{ mine.bet }}!</p>
        <p class="font-bold">{{ mine.auto ? `Cashing out by itself at ${mine.auto}x.` : 'Hold on tight.' }}</p>
      </template>
      <template v-else-if="phase !== 'loading'">
        <template v-if="mine?.cashedAt !== undefined">
          <p class="font-tusker-7600 text-3xl uppercase tabular-nums">You got {{ counted }}!</p>
          <p class="text-sm font-bold">
            You jumped at {{ mine.cashedAt.toFixed(2) }}x.
            {{ phase === 'crashed' ? `Peep went to ${data?.crashedAt?.toFixed(2)}x.` : 'How far will Peep go?' }}
          </p>
        </template>
        <p v-else-if="mine" class="font-tusker-7600 text-3xl uppercase">You lost {{ mine.bet }}</p>
        <p v-else class="font-bold">{{ phase === 'betting' ? 'Get in before takeoff!' : 'Get in on the next flight!' }}</p>
        <BetPicker
          v-model:auto="auto"
          :model-value="amount"
          :bets="BETS"
          :disabled="busy || resting"
          :autos="AUTOS"
          :auto-text="(x) => `${x}x`"
          auto-label="Cash out by itself at"
          @update:model-value="pickAmount"
          @update:auto="emit('feel', 'light')"
        />
        <button
          type="button"
          class="h-20 w-full shrink-0 rounded-2xl border-[3px] border-black shadow-cartoon active:translate-y-0.5 disabled:opacity-50"
          :class="queued ? 'bg-greeny' : 'bg-yellowy'"
          :disabled="busy || resting"
          data-key="Space"
          @click="placeBet"
        >
          <span class="block font-tusker-7600 text-4xl leading-none uppercase">{{ queued ? `In for ${queued}` : `Bet ${amount}` }}</span>
          <span class="text-xs font-bold">{{ queued ? 'Next flight. Tap to cancel' : phase === 'betting' ? 'On this flight' : 'On the next flight' }}</span>
        </button>
      </template>
      <p v-else-if="!error" class="font-bold">Loading…</p>
    </div>
  </div>
</template>
