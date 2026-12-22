<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { SplitTheGApi } from './game'
import { drawScene, HEIGHT, WIDTH } from './scene'
import { createPour, FULL, levelAt, type Pour } from './sim'

const props = defineProps<{ api: SplitTheGApi }>()

type State = 'ready' | 'starting' | 'waiting' | 'pouring' | 'saving' | 'unsaved' | 'done'
const state = ref<State>('ready')
const error = ref('')
const result = ref<Awaited<ReturnType<SplitTheGApi['finish']>>>()
const canvas = ref<HTMLCanvasElement>()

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

async function takePour() {
  if (state.value !== 'ready' && state.value !== 'done') return
  state.value = 'starting'
  error.value = ''
  try {
    const { id, seed } = await props.api.start()
    run = { id, pour: createPour(seed) }
    result.value = undefined
    level = 0
    state.value = 'waiting'
  } catch (e) {
    error.value = (e as Error).message
    state.value = 'ready'
  }
}

/** One press starts the pour, the next one stops it. */
function press(at: number) {
  if (state.value === 'waiting') {
    startedAt = at
    state.value = 'pouring'
  } else if (state.value === 'pouring') {
    stop(at - startedAt)
  }
}

function stop(ms: number) {
  if (!run) return
  stopMs = Math.max(0, ms)
  level = levelAt(run.pour, stopMs)
  void save()
}

async function save() {
  if (!run) return
  state.value = 'saving'
  error.value = ''
  try {
    result.value = await props.api.finish(run.id, stopMs)
    state.value = 'done'
  } catch (e) {
    error.value = (e as Error).message
    state.value = 'unsaved'
  }
}

function onKey(e: KeyboardEvent) {
  if (e.code !== 'Space' || e.repeat) return
  if (state.value !== 'waiting' && state.value !== 'pouring') return
  e.preventDefault()
  press(e.timeStamp)
}

function draw(now: number) {
  frame = requestAnimationFrame(draw)
  if (state.value === 'pouring' && run) {
    level = levelAt(run.pour, now - startedAt)
    if (level >= FULL) stop(now - startedAt)
  }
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
  drawScene(c, {
    level,
    pouring: state.value === 'pouring',
    spilled: level >= FULL,
    reveal: state.value === 'done',
    time: now,
  })
}

onMounted(() => {
  frame = requestAnimationFrame(draw)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <div class="flex h-svh flex-col bg-bluey">
    <h1 class="pt-4 text-center font-tusker-7600 text-4xl uppercase">Split the G</h1>

    <div
      class="relative min-h-0 flex-1 touch-none select-none"
      @pointerdown.prevent="press($event.timeStamp)"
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
    </div>

    <div class="flex min-h-52 items-center justify-center border-t-[3px] border-black bg-white p-4 text-center">
      <div class="w-full max-w-sm" aria-live="polite">
        <template v-if="state === 'done' && result">
          <h2 class="font-tusker-7600 text-3xl uppercase">{{ headline }}</h2>
          <p class="font-tusker-7600 text-5xl">{{ result.score.toFixed(2) }}%</p>
          <p class="text-sm font-bold text-black/60">{{ detail }}</p>
        </template>
        <p v-else-if="state === 'ready' || state === 'starting'" class="font-bold">
          Stop the beer line in the middle of the G. Every pour runs at a different speed.
        </p>
        <p v-else-if="state === 'waiting'" class="font-bold">Ready when you are.</p>
        <p v-else-if="state === 'pouring'" class="font-tusker-7600 text-4xl uppercase">Tap to stop!</p>
        <p v-else-if="state === 'saving'" class="font-bold">Checking your pour…</p>

        <p v-if="error" role="alert" class="font-bold text-red-700">{{ error }}</p>

        <button
          v-if="state === 'ready' || state === 'starting' || (state === 'done' && result?.canRetry)"
          type="button"
          class="mt-3 w-full rounded-2xl border-[3px] border-black bg-yellowy px-4 py-2 text-lg font-black shadow-cartoon disabled:opacity-60"
          :disabled="state === 'starting'"
          @click="takePour"
        >
          {{ state === 'done' ? 'Pour again' : 'Grab a glass' }}
        </button>
        <button
          v-else-if="state === 'unsaved'"
          type="button"
          class="mt-3 w-full rounded-2xl border-[3px] border-black bg-yellowy px-4 py-2 text-lg font-black shadow-cartoon"
          @click="save"
        >
          Send my pour again
        </button>
        <p v-else-if="state === 'done'" class="mt-2 font-bold">Come back tomorrow for your next pour.</p>
      </div>
    </div>
  </div>
</template>
