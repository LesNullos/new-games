<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ConfettiLayer from '../../games/shared/ConfettiLayer.vue'
import { isCalm, shake, vPop } from '../../games/shared/fx'
import GameHeader from '../../games/shared/GameHeader.vue'
import { createSound } from '../../games/shared/sound'
import type { DerbyApi, DerbyState } from './game'
import RooPicture from './RooPicture.vue'
import { BETS, createRace, isSlow, oddsOf, payout, progressAt, RACE_MS, raceTime } from './rules'
import { createScene } from './scene'

const props = defineProps<{ api: DerbyApi }>()
/** For the site's own sounds and haptics. */
const emit = defineEmits<{ feel: [kind: 'light' | 'success' | 'error'] }>()

const data = ref<DerbyState>()
const now = ref(0)
const picked = ref('')
const amount = ref(BETS[0]!)
const sending = ref(false)
const error = ref('')

const track = ref<HTMLElement>()
const confetti = ref<InstanceType<typeof ConfettiLayer>>()
const canvas = ref<HTMLCanvasElement>()
const counted = ref(0)
const leader = ref('')
const call = ref('')

const scene = createScene(isCalm())
const sound = createSound()
let nextBeat = 0
let nextHoof = 0
let hoof = 0
let lastSecond = -1
let calledAt = 0
let ahead = 0
let frame = 0
let loading = false
/** A refresh only clears its own error, not one from a tap. */
let loadFailed = false
let lastLoad = 0
let request = 0
let celebrated = 0

const phase = computed(() => {
  const d = data.value
  if (!d) return 'loading'
  if (now.value < d.lockAt) return 'betting'
  if (now.value < d.raceAt || !d.race) return 'locked'
  return now.value < d.raceAt + RACE_MS ? 'racing' : 'over'
})
const lanes = computed(() => {
  const race = data.value?.race
  return race ? createRace(race.seed, race.order) : []
})
const rows = computed(() => {
  const d = data.value
  if (!d) return []
  const ms = raceTime(now.value - d.raceAt)
  const all = d.runners.map((runner) => {
    const lane = lanes.value.find((l) => l.id === runner.id)
    const place = lane && ms >= lane.finishMs ? lanes.value.indexOf(lane) + 1 : 0
    // They run on a little after the line.
    const beyond = lane && place ? 0.09 * (1 - Math.exp(-(ms - lane.finishMs) / 1900)) : 0
    const progress = lane ? progressAt(lane, ms) + beyond : 0
    return { runner, progress, place, odds: oddsOf(d.runners, runner.id) }
  })
  const ahead = (row: (typeof all)[number]) => all.filter((other) => other.progress > row.progress).length + 1
  return all.map((row) => ({ ...row, rank: row.place || ahead(row) }))
})
const myRow = computed(() => rows.value.find((r) => r.runner.id === mine.value?.runnerId))
const stretch = computed(() => phase.value === 'racing' && !rows.value.some((r) => r.place) && rows.value.some((r) => r.progress > 0.75))
const finished = computed(() => rows.value.some((r) => r.place))
/** Once everyone is in, the top three step up. */
const podium = computed(() => {
  const slowest = lanes.value.at(-1)
  return !!slowest && !!data.value && raceTime(now.value - data.value.raceAt) > slowest.finishMs + 500
})
const favourite = computed(() => Math.min(...rows.value.map((r) => r.odds)))
const longShot = computed(() => Math.max(...rows.value.map((r) => r.odds)))
const backers = (id: string) => data.value?.bets.filter((b) => b.runnerId === id).map((b) => (b.mine ? 'You' : b.player)).join(', ')
const inPlay = computed(() => data.value?.bets.reduce((sum, b) => sum + b.amount, 0) ?? 0)
/** 3, 2, 1, then GO! */
const startCall = computed(() => {
  const left = (data.value?.raceAt ?? 0) - now.value
  if (!data.value || left > 3000 || left < -900) return ''
  return left > 0 ? String(Math.ceil(left / 1000)) : 'Go!'
})
const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`
const mine = computed(() => data.value?.bets.find((b) => b.mine))
const nameOf = (id?: string) => data.value?.runners.find((r) => r.id === id)?.name ?? ''
const winner = computed(() => data.value?.race?.order[0])
const winnings = computed(() =>
  mine.value && mine.value.runnerId === winner.value
    ? payout(mine.value.amount, oddsOf(data.value!.runners, mine.value.runnerId))
    : 0,
)
const countdown = computed(() => {
  const d = data.value
  if (!d) return ''
  const left = Math.max(0, Math.ceil(((phase.value === 'betting' ? d.lockAt : d.raceAt) - now.value) / 1000))
  const two = (n: number) => String(n).padStart(2, '0')
  const hours = Math.floor(left / 3600)
  return `${hours ? `${hours}:` : ''}${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`
})

/** Keeps the newest answer only, and lines our clock up with the server's. */
async function ask(call: () => Promise<DerbyState>) {
  const mineIs = ++request
  const sent = Date.now()
  const state = await call()
  if (mineIs !== request) return
  ahead = state.serverNow - (sent + Date.now()) / 2
  now.value = Date.now() + ahead
  data.value = state
}

async function load() {
  if (loading || sending.value || document.hidden) return
  loading = true
  lastLoad = Date.now()
  try {
    await ask(() => props.api.state())
    if (loadFailed) error.value = ''
    loadFailed = false
  } catch (e) {
    // Mid-race the phone already has everything it needs.
    if (phase.value === 'racing') return
    loadFailed = true
    error.value = (e as Error).message
  } finally {
    loading = false
  }
}

async function placeBet() {
  sound.unlock()
  if (sending.value || !picked.value) return
  sending.value = true
  error.value = ''
  try {
    await ask(() => props.api.bet(picked.value, amount.value))
    sound.tone(523, 1047, 0.2, 0.14)
    emit('feel', 'success')
  } catch (e) {
    error.value = (e as Error).message
    emit('feel', 'error')
  } finally {
    sending.value = false
  }
}

function pick(id: string) {
  if (phase.value !== 'betting' || mine.value) return
  sound.unlock()
  sound.tone(330, 520, 0.08)
  picked.value = id
  emit('feel', 'light')
}

/** Everything you hear and feel, frame by frame. */
function excite() {
  const d = data.value
  if (!d) return
  const second = Math.ceil(((phase.value === 'betting' ? d.lockAt : d.raceAt) - now.value) / 1000)
  if (second !== lastSecond) {
    lastSecond = second
    if (second <= (phase.value === 'betting' ? 5 : 3) && second > 0) {
      sound.tone(440, 440, 0.12, 0.14)
      emit('feel', 'light')
    } else if (second === 0 && phase.value === 'racing') {
      sound.tone(880, 880, 0.5, 0.16)
      emit('feel', 'success')
    }
  }
  if (phase.value === 'locked') sound.crowd(0.05)
  if (phase.value === 'over') sound.crowd(0.03)
  if (phase.value === 'betting') sound.crowd(0)
  if (phase.value !== 'racing') return
  const front = rows.value.find((r) => r.rank === 1)
  if (!front) return
  sound.crowd(finished.value ? 0.16 : 0.04 + front.progress ** 3 * 0.12)
  if (stretch.value && mine.value && now.value > nextBeat) {
    nextBeat = now.value + 420
    sound.heartbeat()
    emit('feel', 'light')
  }
  if (now.value > nextHoof && front.progress < 1) {
    nextHoof = now.value + 210 - front.progress * 110
    hoof++
    sound.tone(hoof % 2 ? 130 : 105, 60, 0.07, 0.2, 'sine')
  }
  if (now.value - d.raceAt > 1200 && front.runner.id !== leader.value && !front.place && now.value - calledAt > 900) {
    leader.value = front.runner.id
    calledAt = now.value
    const own = front.runner.id === mine.value?.runnerId
    call.value = own ? `${front.runner.name} takes the lead! That's yours!` : `${front.runner.name} takes the lead!`
    sound.tick(own ? 12 : 5, 0.1)
    if (own) emit('feel', 'success')
  }
  if (front.place && celebrated !== d.raceAt) {
    celebrated = d.raceAt
    picked.value = ''
    shake(track.value, 10)
    if (winnings.value) {
      confetti.value?.burst(0.5, 0.4, 260)
      sound.win(true)
    } else if (mine.value) sound.lose()
    else sound.win()
    if (mine.value) emit('feel', winnings.value ? 'success' : 'error')
  }
}

function paint(time: number) {
  const el = canvas.value
  const c = el?.getContext('2d')
  const d = data.value
  if (!el || !c || !d) return
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  const width = Math.round(el.clientWidth * ratio)
  const height = Math.round(el.clientHeight * ratio)
  if (el.width !== width || el.height !== height) {
    el.width = width
    el.height = height
  }
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  const racing = phase.value === 'racing' || phase.value === 'over'
  const lead = Math.max(0, ...rows.value.map((r) => r.progress))
  scene.draw(c, el.clientWidth, el.clientHeight, {
    mode: podium.value ? 'podium' : racing ? 'race' : 'gate',
    racers: rows.value.map((r) => ({ ...r, mine: r.runner.id === mine.value?.runnerId })),
    time,
    hype: racing ? Math.min(1, 0.15 + lead ** 3) : 0.1,
    slow: phase.value === 'racing' && isSlow(now.value - d.raceAt),
  })
}

function tick(time: number) {
  frame = requestAnimationFrame(tick)
  now.value = Date.now() + ahead
  excite()
  paint(time)
  if (counted.value !== winnings.value) {
    const target = finished.value ? winnings.value : 0
    counted.value = target ? Math.min(target, counted.value + Math.max(1, Math.ceil(target / 60))) : 0
  }
  const wait = { loading: 2000, betting: 10_000, locked: 1000, racing: Infinity, over: 5000 }[phase.value]
  const needsRace = phase.value === 'locked' && !data.value?.race
  if (Date.now() - lastLoad > (phase.value === 'locked' && !needsRace ? Infinity : wait)) void load()
  if (phase.value === 'betting') leader.value = call.value = ''
}

onMounted(() => {
  void load()
  frame = requestAnimationFrame(tick)
  document.addEventListener('visibilitychange', load)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  document.removeEventListener('visibilitychange', load)
  sound.close()
})
</script>

<template>
  <div class="flex h-svh touch-manipulation flex-col overflow-hidden select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] bg-white">
    <GameHeader :sound="sound" :game="{ id: 'bongaroo-derby', title: 'Bongaroo Derby' }" :how-to="['Pick a kangaroo and bet before the race.', 'If yours wins, you get the odds times your bet.']">
      <slot name="header"><h1 class="py-2 text-center font-tusker-7600 text-3xl uppercase">Bongaroo Derby</h1></slot>
    </GameHeader>
    <p
      class="border-y-[3px] border-black py-1 text-center text-lg font-black tabular-nums"
      :class="stretch ? 'bg-reddy' : 'bg-yellowy'"
    >
      <template v-if="phase === 'betting'">Bets close in {{ countdown }}</template>
      <template v-else-if="phase === 'locked'">Bets are closed! {{ countdown }}</template>
      <template v-else-if="phase === 'racing'">
        {{ finished ? `${nameOf(winner)} wins!` : stretch ? 'Final stretch!' : call || "And they're off!" }}
      </template>
      <template v-else-if="phase === 'over'">{{ nameOf(winner) }} wins!</template>
      <template v-else>Loading…</template>
    </p>

    <div ref="track" class="relative min-h-0 flex-1 overflow-hidden bg-[#150d3b]">
      <canvas ref="canvas" class="absolute inset-0 block h-full w-full" role="img" aria-label="The race"></canvas>

      <div v-if="phase === 'betting'" class="absolute inset-0 grid auto-rows-fr grid-cols-2 gap-2 bg-[#150d3b]/75 p-2">
        <button
          v-for="row in rows"
          :key="row.runner.id"
          type="button"
          class="relative flex min-h-0 items-center gap-1 overflow-hidden rounded-2xl border-[3px] border-black pr-2 text-left shadow-cartoon transition-transform active:scale-95"
          :class="(mine?.runnerId ?? picked) === row.runner.id ? 'bg-yellowy' : mine ? 'bg-white/60' : 'bg-white'"
          :aria-pressed="(mine?.runnerId ?? picked) === row.runner.id"
          :aria-label="`${row.runner.name}, pays ${row.odds.toFixed(1)}x`"
          @click="pick(row.runner.id)"
        >
          <span class="flex h-full max-h-20 shrink-0 origin-bottom items-center transition-transform" :class="(mine?.runnerId ?? picked) === row.runner.id && 'scale-110 -rotate-6'">
            <RooPicture :runner="row.runner" class="aspect-square h-full" />
          </span>
          <span class="min-w-0 flex-1 leading-tight">
            <span class="block truncate font-black">{{ row.runner.name }}</span>
            <span class="block font-tusker-7600 text-2xl">{{ row.odds.toFixed(1) }}x</span>
            <span v-if="backers(row.runner.id)" class="block truncate text-[11px] font-bold text-black/60">{{ backers(row.runner.id) }}</span>
          </span>
          <span
            v-if="row.odds === favourite || row.odds === longShot"
            class="absolute top-0 right-0 rounded-bl-lg border-b-2 border-l-2 border-black px-1.5 text-[10px] font-black"
            :class="row.odds === favourite ? 'bg-greeny' : 'bg-pinky'"
            >{{ row.odds === favourite ? 'Favourite' : 'Long shot' }}</span
          >
        </button>
      </div>

      <p v-if="startCall" class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
        <span v-pop="startCall" class="font-tusker-7600 text-[9rem] text-yellowy uppercase [-webkit-text-stroke:10px_#000] [paint-order:stroke_fill]">{{ startCall }}</span>
      </p>
      <p v-if="finished && !podium" class="pointer-events-none absolute inset-x-0 top-10 z-10 text-center">
        <span v-pop="winner" class="inline-block rounded-2xl border-4 border-black bg-yellowy px-5 pt-1 font-tusker-7600 text-4xl uppercase shadow-cartoon">{{ nameOf(winner) }} wins!</span>
      </p>
      <ConfettiLayer ref="confetti" />
    </div>

    <div class="border-t-[3px] border-black">
      <div class="mx-auto relative flex min-h-40 w-full max-w-sm flex-col justify-center gap-2 px-4 py-3 text-center">
        <p v-if="error" role="alert" class="font-bold text-red-700">{{ error }}</p>
        <template v-if="phase === 'betting' && !mine">
          <div class="mr-12 grid grid-cols-4 gap-2" role="group" aria-label="Your bet">
            <button
              v-for="coins in BETS"
              :key="coins"
              type="button"
              class="min-h-11 rounded-xl border-[3px] border-black font-black"
              :class="amount === coins ? 'bg-black text-white' : 'bg-white'"
              :aria-pressed="amount === coins"
              @click="amount = coins"
            >
              {{ coins }}
            </button>
          </div>
          <button type="button" class="w-full rounded-2xl border-[3px] border-black bg-yellowy px-4 py-2.5 text-lg font-black shadow-cartoon active:translate-y-0.5 disabled:opacity-50" :disabled="!picked || sending" @click="placeBet">
            {{ picked ? `Bet ${amount} on ${nameOf(picked)}` : 'Tap your champion' }}
          </button>
        </template>
        <template v-else-if="phase === 'racing' && myRow && !finished">
          <p v-pop="myRow.rank" class="font-tusker-7600 text-5xl uppercase">{{ ordinal(myRow.rank) }}</p>
          <p class="font-bold">Go {{ myRow.runner.name }}! {{ payout(mine!.amount, myRow.odds) }} coins on the line.</p>
        </template>
        <template v-else-if="phase === 'over' || (phase === 'racing' && finished)">
          <p v-pop="phase" class="font-tusker-7600 text-4xl uppercase">
            {{ !mine ? `${nameOf(winner)} takes it` : winnings ? `You won ${counted}!` : 'You lost' }}
          </p>
          <p v-if="mine" class="font-bold">You had {{ mine.amount }} on {{ nameOf(mine.runnerId) }}.</p>
        </template>
        <template v-else-if="data">
          <p v-if="mine" class="font-bold">
            {{ mine.amount }} on {{ nameOf(mine.runnerId) }}. Pays
            {{ payout(mine.amount, oddsOf(data.runners, mine.runnerId)) }} if they win.
          </p>
          <p v-else class="font-bold">No bet this time. Enjoy the race!</p>
        </template>
        <p v-if="inPlay && phase !== 'racing'" class="text-sm font-bold text-black/60">{{ inPlay }} coins riding on this race</p>
      </div>
    </div>
  </div>
</template>
