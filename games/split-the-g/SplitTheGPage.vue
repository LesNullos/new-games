<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ConfettiLayer from '../shared/ConfettiLayer.vue'
import { isCalm, shake, vPop } from '../shared/fx'
import ClubSide from '../shared/ClubSide.vue'
import GameHeader from '../shared/GameHeader.vue'
import { createSound } from '../shared/sound'
import { game, type DayView, type SplitTheGApi } from './game'
import { drawScene, HEIGHT, TARGET_Y, WIDTH } from './scene'
import { createPour, FALL_MS, FULL, landedAt, TARGET, type Pour } from './sim'

const HOW_TO = [
  'Tap to start the pour, and tap again to stop.',
  'Stop early: the beer still falling lands too.',
  'Closest to the middle of the G wins. You get one pour a day.',
]
const props = defineProps<{ api: SplitTheGApi }>()
/** For the site's own sounds and haptics. */
const emit = defineEmits<{ feel: [kind: 'light' | 'success' | 'error'] }>()

/** Scrolls the list to your own line when it opens. */
const vFind = {
  mounted(el: HTMLElement, { value }: { value: boolean }) {
    const list = el.parentElement!
    if (value) list.scrollTop = el.offsetTop - list.offsetTop - list.clientHeight / 2
  },
}

type State = 'loading' | 'ready' | 'starting' | 'waiting' | 'pouring' | 'saving' | 'unsaved' | 'done'
const state = ref<State>('loading')
const error = ref('')
const today = ref<DayView>()
const result = computed(() => today.value?.board.find((e) => e.mine))
const place = computed(() => (today.value?.board.findIndex((e) => e.mine) ?? -1) + 1)
const nextPour = ref('')
const canvas = ref<HTMLCanvasElement>()
const stage = ref<HTMLElement>()
const confetti = ref<InstanceType<typeof ConfettiLayer>>()
/** The score counts up before the verdict drops. */
const counted = ref(0)
const settled = ref(false)

const calm = isCalm()
const sound = createSound()
let doneAt = 0
let settledAt = 0
let marksShown = 0
let resetsAt = 0
let lastLoad = 0
let loading = false
let ticks = 0
let nextBeat = 0
let zoom = 1
let last = 0

let run: { id: string; pour: Pour } | undefined
let startedAt = 0
let stopMs = 0
let level = 0
let frame = 0

const headline = computed(() => {
  const r = result.value
  if (!r) return ''
  if (r.spilled) return 'Party foul!'
  if (r.score >= 99) return 'Split it!'
  if (r.score >= 95) return 'So close!'
  if (r.score >= 80) return 'Not bad'
  return r.offBy > 0 ? 'Too greedy' : 'Too scared'
})

const detail = computed(() => {
  const r = result.value
  if (!r) return ''
  if (r.spilled) return 'You poured it all over the bar.'
  if (r.offBy === 0) return 'Dead centre.'
  return `${Math.abs(r.offBy).toFixed(2)}% of a glass too ${r.offBy > 0 ? 'high' : 'low'}`
})

const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`

function receive(day: DayView) {
  const changed = today.value && today.value.day !== day.day
  today.value = day
  resetsAt = performance.now() + day.resetsAt - day.serverNow
  if (state.value === 'loading' || (state.value === 'done' && (changed || !result.value))) {
    if (result.value) {
      // Already poured today: go straight to the results.
      level = result.value.spilled ? FULL : TARGET + result.value.offBy
      counted.value = result.value.score
      settled.value = true
      marksShown = Infinity
      state.value = 'done'
    } else {
      level = 0
      settled.value = false
      state.value = 'ready'
    }
  }
}

/** Keeps the board fresh while you look at it. */
async function load() {
  if (loading || document.hidden || !['loading', 'ready', 'done'].includes(state.value)) return
  loading = true
  lastLoad = performance.now()
  try {
    const day = await props.api.state()
    if (['loading', 'ready', 'done'].includes(state.value)) receive(day)
    if (state.value !== 'ready') error.value = ''
  } catch (e) {
    if (!today.value) error.value = (e as Error).message
  } finally {
    loading = false
  }
}

async function takePour() {
  if (state.value !== 'ready') return
  sound.unlock()
  state.value = 'starting'
  error.value = ''
  try {
    const { id, seed } = await props.api.start()
    run = { id, pour: createPour(seed) }
    level = 0
    state.value = 'waiting'
  } catch (e) {
    error.value = (e as Error).message
    state.value = 'ready'
  }
}

/** One press starts the pour, the next one stops it. */
function press() {
  const at = performance.now()
  if (state.value === 'waiting') {
    startedAt = at
    state.value = 'pouring'
    nextBeat = 0
    sound.tone(200, 320, 0.12)
    emit('feel', 'light')
  } else if (state.value === 'pouring') {
    stop(at - startedAt)
  }
}

function stop(ms: number) {
  if (!run) return
  stopMs = Math.max(0, ms)
  sound.tone(900, 300, 0.08, 0.15, 'square')
  emit('feel', 'light')
  void save()
}

async function save() {
  if (!run) return
  state.value = 'saving'
  error.value = ''
  try {
    const verdict = await props.api.finish(run.id, stopMs)
    // Let the last drops land before the verdict.
    const landing = startedAt + stopMs + FALL_MS + 250 - performance.now()
    if (landing > 0) await new Promise((done) => setTimeout(done, landing))
    receive(verdict)
    if (!result.value) {
      // Midnight passed during the pour: it counts for yesterday, and today's is still to play.
      run = undefined
      level = 0
      state.value = 'ready'
      return
    }
    counted.value = ticks = 0
    settled.value = false
    doneAt = performance.now()
    state.value = 'done'
  } catch (e) {
    error.value = (e as Error).message
    state.value = 'unsaved'
  }
}

/** For a pour the server doesn't know anymore. If it did count, this shows the result instead. */
function giveUp() {
  run = undefined
  state.value = 'loading'
  error.value = ''
  void load()
}

/** The big moment, once the score has counted up. */
function settle() {
  const { score, spilled } = result.value!
  settled.value = true
  counted.value = score
  settledAt = performance.now()
  marksShown = 0
  if (score >= 95) {
    confetti.value?.burst(0.5, 0.5, score >= 99 ? 240 : 120)
    shake(stage.value, score >= 99 ? 14 : 7)
    sound.win(score >= 99)
  } else if (score >= 80) {
    confetti.value?.burst(0.5, 0.5, 30)
    sound.tone(523, 784, 0.25, 0.14)
  } else {
    if (spilled) shake(stage.value, 18)
    sound.lose()
  }
  emit('feel', score >= 80 ? 'success' : 'error')
}

/** The closer to the G, the higher the sound, the faster the heart. */
function thrill(now: number) {
  sound.hum(130 * 2 ** (level / 32), 0.06)
  if (level > 25 && level < TARGET + 12 && now > nextBeat) {
    nextBeat = now + 820 - level * 8
    sound.heartbeat()
    emit('feel', 'light')
  }
}

/** A call or an app switch mid-pour lets go of the tap instead of spilling. */
function onHide() {
  if (!document.hidden) void load()
  if (document.hidden && state.value === 'pouring') stop(performance.now() - startedAt)
}

function onKey(e: KeyboardEvent) {
  if (e.code !== 'Space' || e.repeat) return
  if (state.value !== 'waiting' && state.value !== 'pouring') return
  e.preventDefault()
  press()
}

function draw(now: number) {
  frame = requestAnimationFrame(draw)
  if (today.value && state.value === 'done') {
    const left = Math.max(0, Math.ceil((resetsAt - now) / 1000))
    const two = (n: number) => String(n).padStart(2, '0')
    nextPour.value = `${two(Math.floor(left / 3600))}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`
  }
  if (now - lastLoad > (now > resetsAt ? 2000 : 10_000)) void load()
  const board = today.value?.board ?? []
  if (settled.value && marksShown < board.length && now > settledAt + 500 + marksShown * 160) {
    sound.tick(marksShown++ + 2, 0.08)
  }
  const poured = run && ['pouring', 'saving', 'unsaved', 'done'].includes(state.value)
  const sinceStop = state.value === 'pouring' ? -1 : now - startedAt - stopMs
  const landing = poured && sinceStop < FALL_MS
  if (run && poured) level = landedAt(run.pour, now - startedAt, state.value === 'pouring' ? Infinity : stopMs)
  if (landing) thrill(now)
  else sound.hush()
  if (state.value === 'pouring') {
    if (level >= FULL) stop(now - startedAt)
  }
  if (state.value === 'done' && !settled.value) {
    const t = Math.min(1, (now - doneAt) / 900)
    counted.value = result.value!.score * (1 - (1 - t) ** 3)
    if (counted.value > ticks * 8) sound.tick(ticks++, 0.07)
    if (t === 1) settle()
  }
  const close = ['pouring', 'saving', 'unsaved'].includes(state.value) || (state.value === 'done' && !settled.value)
  const goal = close && !calm ? 1 + 0.55 * Math.min(1, Math.max(0, (level - 18) / (TARGET - 18))) : 1
  zoom += (goal - zoom) * (1 - Math.exp(-Math.min(100, now - last) / 160))
  last = now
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
  const scale = Math.min(width / WIDTH, height / HEIGHT)
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, width, height)
  c.setTransform(scale, 0, 0, scale, (width - WIDTH * scale) / 2, height - HEIGHT * scale)
  // Lean in on the G as the beer gets close.
  c.translate(WIDTH / 2, TARGET_Y)
  c.scale(zoom, zoom)
  c.translate(-WIDTH / 2, -TARGET_Y)
  drawScene(c, {
    level,
    // Falling things speed up, hence the squares.
    stream: landing
      ? { top: Math.max(0, sinceStop / FALL_MS) ** 2, bottom: Math.min(1, Math.max(0, now - startedAt) / FALL_MS) ** 2 }
      : undefined,
    stir: !poured ? 0 : landing ? 1 : Math.exp(-(sinceStop - FALL_MS) / 130),
    spilled: level >= FULL,
    reveal: state.value === 'done' && settled.value,
    // Worst first, so the winner lands last.
    marks: (state.value === 'done' && settled.value ? [...board].reverse().slice(0, marksShown) : []).map(
      (e) => ({ name: e.mine ? 'You' : e.name, level: e.spilled ? FULL : TARGET + e.offBy, mine: e.mine, first: e === board[0] }),
    ),
    time: now,
  })
}

onMounted(() => {
  void load()
  frame = requestAnimationFrame(draw)
  window.addEventListener('keydown', onKey)
  document.addEventListener('visibilitychange', onHide)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  window.removeEventListener('keydown', onKey)
  document.removeEventListener('visibilitychange', onHide)
  sound.close()
})
</script>

<template>
  <div class="flex h-svh touch-manipulation lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:grid-rows-[auto_auto_minmax(0,1fr)_auto] [&_button]:cursor-pointer pb-[env(safe-area-inset-bottom)] flex-col overflow-hidden select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] bg-bluey">
    <GameHeader :sound="sound" :game="game" :how-to="HOW_TO" :quiet="state !== 'ready' && !(state === 'done' && settled)">
      <slot name="header"><h1 class="py-2 text-center font-tusker-7600 text-3xl uppercase">Split the G</h1></slot>
    </GameHeader>
    <ClubSide keys="Space to pour and to stop" />

    <div
      ref="stage"
      class="relative min-h-0 flex-1 touch-none overflow-hidden select-none lg:col-start-1 lg:row-span-full lg:row-start-1 lg:border-y-0 lg:border-r-[3px] lg:border-black"
      :data-key="['waiting', 'pouring'].includes(state) ? 'Space' : undefined"
      @pointerdown.prevent="press()"
    >
      <canvas
        ref="canvas"
        class="absolute inset-0 block h-full w-full"
        role="img"
        aria-label="A pint glass with a G on it"
      ></canvas>
      <p
        v-if="state === 'waiting'"
        class="pointer-events-none absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full border-[3px] border-black bg-yellowy px-4 py-1 font-black shadow-cartoon"
      >
        Tap to pour, tap again to stop
      </p>
      <ConfettiLayer ref="confetti" />
    </div>

    <div class="flex h-60 shrink-0 items-center lg:col-start-2 lg:row-start-4 lg:border-t-0 justify-center border-t-[3px] border-black bg-white px-4 py-3 text-center">
      <div class="w-full max-w-sm" aria-live="polite">
        <template v-if="state === 'done' && result && !settled">
          <p class="font-tusker-7600 text-6xl tabular-nums">{{ counted.toFixed(2) }}%</p>
        </template>
        <template v-else-if="state === 'done' && result">
          <h2 v-pop="headline" class="font-tusker-7600 text-3xl uppercase">{{ headline }} {{ result.score.toFixed(2) }}%</h2>
          <p class="text-sm font-bold">
            {{ detail }}{{ detail.endsWith('.') ? '' : '.' }}
            {{ place === 1 ? "You're in the lead!" : `${ordinal(place)} of ${today!.board.length} so far.` }}
          </p>
          <ol class="mt-2 h-28 touch-pan-y overflow-y-auto overscroll-contain rounded-xl border-[3px] border-black text-left">
            <li
              v-for="(entry, i) in today!.board"
              :key="i"
              class="flex items-center gap-2 border-t border-black/10 px-3 py-1 text-sm font-bold first:border-t-0"
              v-find="entry.mine"
              :class="entry.mine && 'bg-yellowy'"
            >
              <span class="w-5 font-tusker-7600 text-lg leading-none">{{ i + 1 }}</span>
              <span class="min-w-0 flex-1 truncate">{{ entry.mine ? 'You' : entry.name }}</span>
              <span class="text-xs text-black/60">{{ entry.spilled ? 'Spilled' : entry.offBy === 0 ? 'Dead centre' : `${Math.abs(entry.offBy).toFixed(2)} ${entry.offBy > 0 ? 'high' : 'low'}` }}</span>
              <span class="w-16 text-right tabular-nums">{{ entry.score.toFixed(2) }}%</span>
            </li>
          </ol>
          <p class="mt-1.5 text-sm font-bold tabular-nums">Next pour in {{ nextPour }}</p>
        </template>
        <template v-else-if="state === 'ready' || state === 'starting'">
          <p class="font-tusker-7600 text-2xl uppercase">One pour. Make it count.</p>
          <p class="text-sm font-bold">Get the beer line to the middle of the G. Stop early: what's still falling lands too.</p>
          <p class="mt-1 text-sm font-bold text-black/60">
            {{ today?.poured ? `${today.poured} poured today. Pour to see where they landed.` : 'Be the first to pour today.' }}
            </p>
          <p v-if="today?.champion" class="truncate text-sm font-bold text-black/60">
            Yesterday's winner: {{ today.champion.name }}, {{ today.champion.score.toFixed(2) }}%
          </p>
        </template>
        <p v-else-if="state === 'loading' && !error" class="font-bold">Loading…</p>
        <p v-else-if="state === 'waiting'" class="font-bold">Ready when you are.</p>
        <p v-else-if="state === 'pouring'" class="font-tusker-7600 text-4xl uppercase">Tap to stop!</p>
        <p v-else-if="state === 'saving'" class="font-bold">Last drops…</p>

        <p v-if="error" role="alert" class="font-bold text-red-700">{{ error }}</p>

        <button
          v-if="state === 'ready' || state === 'starting'"
          type="button"
          class="mt-3 h-16 w-full rounded-2xl border-[3px] border-black bg-yellowy font-tusker-7600 text-3xl uppercase shadow-cartoon active:translate-y-0.5 disabled:opacity-60"
          :disabled="state === 'starting'"
          data-key="Space"
          @click="takePour"
        >
          Pour today's pint
        </button>
        <button
          v-else-if="state === 'unsaved'"
          type="button"
          class="mt-3 w-full rounded-2xl border-[3px] border-black bg-yellowy px-4 py-2.5 text-lg font-black shadow-cartoon active:translate-y-0.5"
          @click="save"
        >
          Send my pour again
        </button>
        <button v-if="state === 'unsaved'" type="button" class="mt-1 min-h-11 w-full font-black" @click="giveUp">Start over</button>
      </div>
    </div>
  </div>
</template>
