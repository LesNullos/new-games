<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useClub } from '../shared/club'
import BetPicker from '../shared/BetPicker.vue'
import ConfettiLayer from '../shared/ConfettiLayer.vue'
import { shake, vPop } from '../shared/fx'
import GameError from '../shared/GameError.vue'
import ClubSide from '../shared/ClubSide.vue'
import GameHeader from '../shared/GameHeader.vue'
import { createSound } from '../shared/sound'
import { game, type MarketApi, type MarketState, type Trade } from './game'
import { headline } from './news'
import { BETS, FEE, OPEN_MS, RUSH_TICKS, SHORT_LIMIT, START_PRICE, stockOf, TARGETS, TICK_MS, TICKS, valueOf, worthOf, type Side } from './rules'
import { createScene } from './scene'

const HOW_TO = [
  'Buy if you think the price goes up. Short if you think it goes down.',
  'Get out while your return is green. It costs 3%.',
  'Rush hour is twice as wild, then the bell closes everything.',
]
const props = defineProps<{ api: MarketApi }>()
/** For the site's own haptics. */
const emit = defineEmits<{ feel: [kind: 'light' | 'success' | 'error'] }>()

/** Callouts while holding: what the trade is worth, times what you put in. */
const MILESTONES = [
  { at: 1.25, text: 'Stonks!' },
  { at: 1.5, text: 'Up 50%!' },
  { at: 2, text: 'Doubled!' },
  { at: 3, text: 'Tripled!' },
  { at: 5, text: 'To the moon!' },
]

const data = ref<MarketState>()
const amount = ref(BETS[0]!)
/** Close by itself at this return, or 0 for never. */
const goal = ref(0)
const price = ref(START_PRICE)
const phase = ref<'loading' | 'open' | 'closed'>('loading')
const rush = ref(false)
/** Until the bell, or until the next day. */
const seconds = ref(0)
const busy = ref(false)
/** Ignores taps for a moment, so a double tap on "Buy" can't close it, or the other way around. */
const resting = ref(false)
/** What each of my trades made since the page opened. */
const results = ref(new Map<number, number>())
const streak = ref(0)
/** A trade to make when the market opens. */
const queued = ref<Side>()
const callout = ref<{ key: number; text: string }>()
const news = ref<{ key: number; text: string; up: boolean }>()
const error = ref('')
const box = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const confetti = ref<InstanceType<typeof ConfettiLayer>>()

const club = useClub()
const scene = createScene()
const sound = createSound()

/** Server clock minus ours. It drifts to `target` so the chart never jumps. */
let ahead = 0
let target = 0
let bestTrip = Infinity
/** How far into the day the chart is, in ticks. */
let tick = 0
let passed = 0
/** My trades that were still open last time we heard. */
const unsettled = new Set<number>()
let deepest = 1
let nextBeat = 0
let calls = 0
let calloutTimer = 0
let newsTimer = 0
let restTimer = 0
let frame = 0
let timer = 0
let last = 0
let lastLoad = 0
let loading = false
let loadFailed = false

const newest = computed(() => data.value?.prices.at(-1) ?? START_PRICE)
const holding = computed(() => data.value?.trades.find((t) => t.mine && t.closedAt === undefined))
const worthNow = (t: Trade) => t.won ?? worthOf(t.side, t.amount, t.price, newest.value)
/** What closing right now gives back. */
const worth = computed(() => (holding.value ? worthNow(holding.value) : 0))
/** Return on investment, after the fee: what closing right now makes, compared to what was put in. */
const roi = computed(() => {
  const trade = holding.value
  return trade ? `${signed(Math.round((worth.value / trade.amount - 1) * 100))}%` : ''
})
const tally = computed(() => [...results.value.values()].reduce((sum, n) => sum + n, 0))
const change = computed(() => Math.round((newest.value / START_PRICE - 1) * 100))
const stock = computed(() => stockOf(data.value?.day ?? 0))
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

/** Everyone in the market: open trades first, then those that just closed. */
const traders = computed(() => {
  const d = data.value
  if (!d) return []
  const recent = d.trades.filter((t) => t.closedAt === undefined || t.closedAt > d.prices.length - 17)
  return recent.sort((a, b) => Number(a.closedAt !== undefined) - Number(b.closedAt !== undefined) || Number(b.mine) - Number(a.mine))
})

/** Today's best traders. You're always on it. */
const ranking = computed(() => {
  const totals = new Map<string, { name: string; mine: boolean; profit: number }>()
  for (const trade of data.value?.trades ?? []) {
    const name = trade.mine ? 'You' : trade.name
    const row = totals.get(name) ?? { name, mine: trade.mine, profit: 0 }
    row.profit += worthNow(trade) - trade.amount
    totals.set(name, row)
  }
  const rows = [...totals.values()].sort((a, b) => b.profit - a.profit).map((row, i) => ({ ...row, place: i + 1 }))
  return rows.filter((row) => row.place <= 3 || row.mine)
})

function shout(text: string) {
  callout.value = { key: ++calls, text }
  clearTimeout(calloutTimer)
  calloutTimer = window.setTimeout(() => (callout.value = undefined), 1400)
}
function rest() {
  resting.value = true
  clearTimeout(restTimer)
  restTimer = window.setTimeout(() => (resting.value = false), 600)
}

function closed(trade: Trade) {
  const profit = trade.won! - trade.amount
  void club?.refresh()
  rest()
  sound.hush()
  if (profit > 0) {
    streak.value++
    const times = trade.won! / trade.amount
    shout(deepest < 0.75 ? `Diamond hands! +${profit}` : streak.value > 2 ? `${streak.value} in a row! +${profit}` : `+${profit}`)
    confetti.value?.burst(0.5, 0.5, Math.min(400, 60 + times * 60))
    if (times >= 1.5) shake(box.value, 14)
    sound.win(times >= 1.4)
    emit('feel', 'success')
    return
  }
  streak.value = 0
  if (trade.forced) {
    shout(trade.side === 'down' ? 'Short squeezed!' : 'Wiped out!')
    shake(box.value, 16)
    sound.lose()
    emit('feel', 'error')
  } else {
    sound.tone(300, 140, 0.35, 0.12)
    emit('feel', 'light')
  }
}

function receive(state: MarketState, sent: number) {
  const before = data.value
  // Answers can overtake each other: never go back in time.
  if (before && state.serverNow < before.serverNow) return
  const got = performance.now()
  bestTrip *= 1.02
  // The fastest answer has the most trustworthy clock.
  if (got - sent <= bestTrip) {
    bestTrip = got - sent
    target = state.serverNow - (sent + got) / 2
    if (!before || Math.abs(target - ahead) > 1000) ahead = target
  }
  const last = holding.value
  const fresh = before?.day !== state.day
  if (fresh) {
    price.value = before ? START_PRICE : state.prices.at(-1)!
    news.value = undefined
    error.value = ''
  }
  data.value = state

  const all = [...state.yesterday, ...state.trades]
  for (const trade of all) {
    // Skip what was already over when the page opened
    if (trade.mine && (before ? state.trades.includes(trade) || results.value.has(trade.id) : trade.closedAt === undefined)) {
      results.value.set(trade.id, (trade.won ?? 0) - trade.amount)
    }
  }
  // Away for so long that the server moved on: we can't know how those ended, so leave them out.
  if (fresh) {
    for (const id of results.value.keys()) {
      const known = all.find((t) => t.id === id)
      if (!known && unsettled.has(id)) results.value.delete(id)
    }
  }
  for (const trade of all) {
    if (trade.mine && trade.closedAt === undefined) unsettled.add(trade.id)
    else unsettled.delete(trade.id)
  }
  const latest = state.prices.length - 1
  if (before && !fresh && !document.hidden) {
    for (let at = Math.max(before.prices.length, latest - 3); at <= latest; at++) {
      const ratio = state.prices[at]! / state.prices[at - 1]!
      if (ratio > 1.2 || ratio < 0.8) breaking(at, ratio > 1)
      else if (at === latest) sound.tone(ratio > 1 ? 620 : 380, ratio > 1 ? 760 : 310, 0.06, holding.value ? 0.07 : 0.03)
    }
  }
  const trade = holding.value
  if (trade && trade.id !== last?.id) {
    const value = valueOf(trade.side, trade.price, newest.value)
    passed = MILESTONES.filter((m) => value >= m.at).length
    deepest = 1
  }
  const over = last && all.find((t) => t.id === last.id && t.closedAt !== undefined)
  if (over) closed(over)
}

function breaking(at: number, up: boolean) {
  news.value = { key: at, text: headline(data.value!.day, at, up), up }
  clearTimeout(newsTimer)
  newsTimer = window.setTimeout(() => (news.value = undefined), 3200)
  const good = holding.value && (holding.value.side === 'up') === up
  shake(box.value, holding.value ? 14 : 7)
  if (up) [523, 659, 784].forEach((f, i) => sound.tone(f, f * 1.2, 0.14, 0.12, 'square', i * 0.06))
  else sound.tone(420, 60, 0.5, 0.2, 'sawtooth')
  if (holding.value) emit('feel', good ? 'success' : 'error')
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

async function act(call: () => Promise<MarketState>) {
  if (busy.value || resting.value || !data.value) return
  sound.unlock()
  busy.value = true
  error.value = ''
  loadFailed = false
  emit('feel', 'light')
  const before = holding.value
  try {
    const sent = performance.now()
    receive(await call(), sent)
  } catch (e) {
    // The market may have closed it first: only complain if nothing changed.
    await load()
    if (holding.value?.id === before?.id) error.value = (e as Error).message
  } finally {
    busy.value = false
    void club?.refresh()
  }
}

async function open(side: Side) {
  error.value = club?.refuse(amount.value) ?? ''
  if (error.value) return emit('feel', 'error')
  await act(() => props.api.open(side, amount.value, goal.value || undefined))
  if (!holding.value) return
  rest()
  if (side === 'up') sound.tone(300, 900, 0.18, 0.14)
  else sound.tone(700, 240, 0.18, 0.14)
}
function queue(side: Side) {
  sound.unlock()
  queued.value = queued.value === side ? undefined : side
  sound.tone(330, queued.value ? 620 : 220, 0.1)
  emit('feel', 'light')
}
function close() {
  const trade = holding.value
  if (trade && phase.value === 'open') void act(() => props.api.close(trade.id))
}

function advance(now: number, dt: number) {
  const d = data.value
  if (!d) return
  ahead += (target - ahead) * (1 - Math.exp(-dt / 400))
  const time = now + ahead
  const isOpen = time >= d.openAt && time < d.closeAt
  if (phase.value === 'open' && !isOpen) {
    // The closing bell
    for (const delay of [0, 0.22, 0.44]) sound.tone(1300, 1250, 0.5, 0.12, 'triangle', delay)
    sound.hush()
    rest()
  }
  phase.value = isOpen ? 'open' : 'closed'
  tick = Math.min(TICKS, Math.max(d.prices.length - 1, (time - d.openAt) / TICK_MS))
  price.value += (newest.value - price.value) * (1 - Math.exp(-dt / 110))
  const left = Math.max(0, Math.ceil(((isOpen ? d.closeAt : d.nextAt) - time) / 1000))
  if (isOpen && left !== seconds.value && left <= 5) sound.tone(660, 660, 0.09, 0.12)
  seconds.value = left
  const rushing = isOpen && tick > TICKS - RUSH_TICKS
  if (rushing && !rush.value) {
    shout('Rush hour!')
    ;[440, 554, 659, 880].forEach((f, i) => sound.tone(f, f, 0.14, 0.12, 'square', i * 0.08))
  }
  rush.value = rushing
  if (isOpen && queued.value && !busy.value && !resting.value) {
    const side = queued.value
    queued.value = undefined
    if (!holding.value) void open(side)
  }
  if (!isOpen) return

  const trade = holding.value
  if (!trade) return
  const value = valueOf(trade.side, trade.price, price.value)
  deepest = Math.min(deepest, value)
  sound.hum(150 * Math.min(4, Math.max(0.5, value)), 0.035)
  if (value >= (MILESTONES[passed]?.at ?? Infinity)) {
    shout(MILESTONES[passed]!.text)
    confetti.value?.burst(0.7, 0.45, 30 + passed * 30)
    sound.tick(3 + passed++ * 2, 0.14)
    emit('feel', 'success')
  }
  // Close to losing it all, or far ahead
  const danger = trade.side === 'down' ? price.value / trade.price > 1.3 : value < 0.4
  if ((rush.value || value > 1.4 || danger) && now > nextBeat) {
    nextBeat = now + (danger ? 420 : 750)
    sound.heartbeat()
    emit('feel', 'light')
  }
}

function draw(now: number) {
  frame = requestAnimationFrame(draw)
  const dt = Math.min(100, Math.max(0, now - last))
  last = now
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
  scene.draw(c, el.clientWidth, el.clientHeight, ratio, dt, {
    prices: data.value?.prices ?? [],
    tick,
    price: price.value,
    trades: data.value?.trades ?? [],
    mine: holding.value,
    roi: roi.value,
    time: now,
  })
}

function poll() {
  const d = data.value
  const newDay = d && performance.now() + ahead >= d.nextAt
  if (performance.now() - lastLoad >= (newDay ? 200 : phase.value === 'closed' ? 1000 : 350)) void load()
}

function onVisibility() {
  if (document.hidden) {
    sound.hush()
    // Don't trade for someone who isn't looking.
    queued.value = undefined
  } else void load()
}

onMounted(() => {
  void load()
  frame = requestAnimationFrame(draw)
  timer = window.setInterval(poll, 60)
  document.addEventListener('visibilitychange', onVisibility)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  clearInterval(timer)
  for (const t of [calloutTimer, newsTimer, restTimer]) clearTimeout(t)
  document.removeEventListener('visibilitychange', onVisibility)
  sound.close()
})
</script>

<template>
  <div
    class="flex h-svh touch-manipulation lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:grid-rows-[auto_auto_minmax(0,1fr)_auto] [&_button]:cursor-pointer pb-[env(safe-area-inset-bottom)] flex-col overflow-hidden bg-white select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]"
  >
    <GameHeader :sound="sound" :game="game" :how-to="HOW_TO">
      <slot name="header"><h1 class="py-2 text-center font-tusker-7600 text-3xl uppercase">Shack Street</h1></slot>
    </GameHeader>
    <ClubSide keys="↑ to buy, ↓ to short, Space to close" />

    <ul class="flex h-13 shrink-0 lg:col-start-2 lg:row-start-2 items-center gap-1.5 overflow-x-auto px-2 pb-2" aria-label="Who's in">
      <li v-if="!traders.length" class="w-full text-center text-sm font-bold text-black/60">Nobody's in yet</li>
      <li
        v-for="trade in traders"
        :key="trade.id"
        class="shrink-0 rounded-xl border-[3px] border-black px-2 text-center text-xs leading-tight font-bold tabular-nums"
        :class="[worthNow(trade) > trade.amount ? 'bg-greeny' : 'bg-reddy', trade.closedAt !== undefined && 'opacity-50']"
      >
        {{ trade.mine ? 'You' : trade.name }}<br />
        {{ trade.side === 'up' ? '▲' : '▼' }} {{ signed(worthNow(trade) - trade.amount) }}
      </li>
    </ul>

    <div ref="box" class="relative min-h-0 flex-1 overflow-hidden border-y-[3px] border-black lg:col-start-1 lg:row-span-full lg:row-start-1 lg:border-y-0 lg:border-r-[3px] bg-[#12082f]">
      <canvas ref="canvas" class="absolute inset-0 block h-full w-full" role="img" aria-label="Price chart"></canvas>
      <div v-if="data" class="pointer-events-none absolute inset-x-0 top-0">
        <div class="h-2 bg-black/50">
          <div
            class="h-full origin-left"
            :class="rush ? 'bg-reddy' : 'bg-yellowy'"
            :style="{ transform: `scaleX(${phase === 'open' ? (seconds * 1000) / OPEN_MS : 0})`, transition: 'transform 1s linear' }"
          ></div>
        </div>
        <div class="flex items-start justify-between p-2">
          <p
            class="min-w-14 rounded-full border-[3px] border-black px-3 text-center text-lg font-black tabular-nums"
            :class="tally > 0 ? 'bg-greeny' : tally < 0 ? 'bg-reddy' : 'invisible'"
            aria-label="Up or down so far"
          >
            {{ signed(tally) }}
          </p>
          <div class="text-center text-white">
            <p class="text-xs font-bold">{{ stock.name }}</p>
            <p data-price class="font-tusker-7600 text-4xl leading-none tabular-nums [-webkit-text-stroke:6px_#000] [paint-order:stroke_fill]">
              {{ stock.ticker }} {{ price.toFixed(1) }}
            </p>
          </div>
          <p
            class="min-w-14 rounded-full border-[3px] border-black px-3 text-center text-lg font-black tabular-nums"
            :class="change > 0 ? 'bg-greeny' : change < 0 ? 'bg-reddy' : 'bg-white'"
            aria-label="Change today"
          >
            {{ signed(change) }}%
          </p>
        </div>
        <p
          v-if="news && phase === 'open'"
          :key="news.key"
          v-pop="news.key"
          class="mx-2 rounded-xl border-[3px] border-black px-2 py-0.5 text-center text-sm leading-tight font-black"
          :class="news.up ? 'bg-greeny' : 'bg-reddy'"
          aria-live="polite"
        >
          {{ news.text }}!
        </p>
      </div>
      <p v-if="callout" :key="callout.key" class="pointer-events-none absolute inset-x-0 z-30 text-center" :class="phase === 'closed' ? 'top-1/2' : 'top-[42%]'" aria-live="polite">
        <span v-pop="callout.key" class="inline-block font-tusker-7600 text-5xl text-yellowy uppercase [-webkit-text-stroke:10px_#000] [paint-order:stroke_fill]">{{ callout.text }}</span>
      </p>
      <p
        v-if="phase === 'open'"
        v-pop="rush ? seconds : 0"
        class="pointer-events-none absolute bottom-2 left-2 rounded-full border-[3px] border-black px-3 text-sm font-black tabular-nums"
        :class="rush ? 'bg-reddy' : 'bg-white'"
      >
        {{ rush ? `Rush hour! ${seconds}` : `Closes in ${seconds}` }}
      </p>
      <ConfettiLayer ref="confetti" />
      <div v-if="phase === 'closed' && data" class="absolute inset-x-3 top-20 bottom-2 flex items-center justify-center">
        <div class="max-h-full w-full max-w-xs overflow-hidden rounded-2xl border-[3px] border-black bg-white p-2 text-center shadow-cartoon">
          <h2 class="font-tusker-7600 text-2xl uppercase">Closing bell!</h2>
          <ol class="mt-1 space-y-0.5">
            <li
              v-for="row in ranking"
              :key="row.name"
              class="flex justify-between rounded-lg border-2 border-black px-2 text-sm font-black"
              :class="row.mine ? 'bg-yellowy' : 'bg-white'"
            >
              <span class="truncate">{{ row.place }}. {{ row.name }}</span>
              <span class="tabular-nums" :class="row.profit > 0 ? 'text-emerald-700' : 'text-red-700'">{{ signed(row.profit) }}</span>
            </li>
            <li v-if="!ranking.length" class="text-sm font-bold">Nobody traded today.</li>
          </ol>
        </div>
      </div>
    </div>

    <div class="relative mx-auto flex h-52 w-full max-w-sm lg:col-start-2 lg:row-start-4 shrink-0 flex-col justify-center gap-2 px-4 py-3 text-center">
      <GameError :text="error" />
      <button
        v-if="holding && phase === 'open'"
        type="button"
        class="min-h-0 w-full flex-1 touch-none rounded-2xl border-[3px] border-black font-tusker-7600 uppercase shadow-cartoon active:translate-y-0.5"
        :class="worth > holding.amount ? 'bg-greeny' : 'bg-reddy'"
        :disabled="busy || resting"
        @pointerdown.prevent="close"
        data-key="Space"
          @click="close"
      >
        <span class="block text-2xl">{{ busy ? 'Closing…' : holding.side === 'up' ? 'Sell for' : 'Close short for' }} {{ worth }}</span>
        <span class="block text-6xl tabular-nums" data-roi>{{ roi }}</span>
        <span class="block text-xl tabular-nums">{{ signed(worth - holding.amount) }} on {{ holding.amount }}{{ holding.target ? ` · Auto +${holding.target}%` : '' }}</span>
      </button>
      <template v-else-if="data">
        <p v-if="phase === 'closed'" class="font-black">Opens in {{ seconds }}. Get in early?</p>
        <p v-else class="text-sm leading-tight font-bold">
          Up or down? Getting out costs {{ FEE * 100 }}%. Shorts end by themselves if the price climbs {{ Math.round((SHORT_LIMIT - 1) * 100) }}%.
        </p>
        <BetPicker
          v-model="amount"
          v-model:auto="goal"
          :bets="BETS"
          :disabled="busy"
          :autos="TARGETS"
          :auto-text="(x) => `+${x}%`"
          auto-label="Close by itself at"
          @update:auto="emit('feel', 'light')"
        />
        <div class="grid h-20 grid-cols-2 gap-2">
          <button
            v-for="way in [
              { side: 'up', name: 'Buy', hint: 'Wins if it goes up', color: 'bg-greeny' },
              { side: 'down', name: 'Short', hint: 'Wins if it goes down', color: 'bg-reddy' },
            ] as const"
            :key="way.side"
            type="button"
            class="rounded-2xl border-[3px] border-black shadow-cartoon active:translate-y-0.5 disabled:opacity-50"
            :class="[way.color, queued && queued !== way.side && 'opacity-40']"
            :aria-pressed="queued === way.side"
            :disabled="phase === 'open' && (busy || resting)"
            :data-key="way.side === 'up' ? 'ArrowUp' : 'ArrowDown'"
            @click="phase === 'open' ? open(way.side) : queue(way.side)"
          >
            <span class="block font-tusker-7600 text-3xl leading-none uppercase">{{ way.name }} {{ way.side === 'up' ? '▲' : '▼' }}</span>
            <span class="text-xs font-bold">{{ queued === way.side ? `In for ${amount}! Tap to cancel` : way.hint }}</span>
          </button>
        </div>
      </template>
      <p v-else-if="!error" class="font-bold">Loading…</p>
    </div>
  </div>
</template>
