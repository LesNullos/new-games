<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ConfettiLayer from '../shared/ConfettiLayer.vue'
import { shake, vPop } from '../shared/fx'
import GameHeader from '../shared/GameHeader.vue'
import { createSound } from '../shared/sound'
import type { ShackApi, Spin } from './game'
import { BETS, BRICK, costOf, FLOORS, FREE_SPINS, HATS, isFeature, MORE_HATS, PAYS, WOLVES } from './rules'
import type { Act, Bought, SymbolId, Win } from './rules'
import { drawClimb, drawHouses, drawReels, FEATURE_NAMES, prizeText } from './scene'
import SymbolPicture from './SymbolPicture.vue'

const props = defineProps<{ api: ShackApi }>()
/** For the site's own haptics. */
const emit = defineEmits<{ feel: [kind: 'light' | 'success' | 'error'] }>()

/** Symbols per millisecond at full speed. */
const SPEED = 0.024
const AUTO_SPINS = 25

const state = ref<'idle' | 'spinning' | 'bonus'>('idle')
const bet = ref(BETS[0]!)
/** Up or down since the page opened: bets come off at the spin, winnings go on when they show. */
const tally = ref(0)
const banner = ref<{ key: number; text: string }>()
const error = ref('')
const showPays = ref(false)
/** Automatic spins left. */
const auto = ref(0)
const buying = ref(false)
const turbo = ref(false)
const box = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const confetti = ref<InstanceType<typeof ConfettiLayer>>()

interface Reel {
  turned: number
  from: number
  to: number
  stopAt: number
  length: number
  spinning: boolean
  landedAt: number
  /** The real symbols, by position. Everything else is a blur of fillers. */
  faces: Map<number, SymbolId>
}

const sound = createSound()
const FIRST: SymbolId[][] = [
  ['hay', 'strawPig', 'brick'],
  ['pint', 'woodPig', 'log'],
  ['brick', 'brickPig', 'pint'],
  ['log', 'wild', 'hay'],
  ['pint', 'wolf', 'brick'],
]
const facesAt = (symbols: SymbolId[], turned: number) => new Map(symbols.map((symbol, row) => [turned - row, symbol]))
const reels: Reel[] = FIRST.map((symbols) => ({
  turned: 0,
  from: 0,
  to: 0,
  stopAt: 0,
  length: 0,
  spinning: false,
  landedAt: -9999,
  faces: facesAt(symbols, 0),
}))
/** What blurs past while the reels turn. The real result always comes from the server. */
const BLUR: SymbolId[] = ['hay', 'brick', 'strawPig', 'log', 'pint', 'hat', 'hay', 'woodPig', 'log', 'brick', 'brickPig', 'hay', 'wolf', 'log', 'pint']

function blurAt(index: number) {
  const symbol = BLUR[((index % BLUR.length) + BLUR.length) % BLUR.length]!
  // No wolves in free spins
  return symbol === 'wolf' && frames ? 'pint' : symbol
}

/** Where the reels are heading, once the server has answered. */
let landing: { symbols: SymbolId[][]; done: () => void } | undefined
let paid = 0
let hurry = false
let tense = -1
let wins: Win[] = []
let sign = 'Good luck!'
let counting: { to: number; at: number; length: number } | undefined
let ticks = 0
let nextBeat = 0

/** What the canvas shows, and when that step began. */
let stage: 'reels' | 'climb' | 'houses' = 'reels'
let since = 0
let rows = 3
let hot: SymbolId | undefined
let hud: { total: number; text: string } | undefined
let frames: number[] | undefined
let builtAt: number[] = []
let thrown: number[] = []
let climbing = { floor: 0, length: 0 }
let floorsPassed = 0
let opened = new Map<number, { text: string; at: number }>()

let banners = 0
let bannerTimer = 0
let frame = 0
let last = 0
let waits: { until: number; done: () => void }[] = []

/** Runs on the same clock as the drawing, so it pauses with it when the app is in the background. */
let clock = 0
const wait = (ms: number) => new Promise<void>((done) => waits.push({ until: clock + ms, done }))

const buttonText = computed(() =>
  state.value === 'spinning' ? 'Stop' : state.value === 'bonus' ? 'Bonus time!' : `Spin ${bet.value}`,
)

const floorsTotal = FLOORS.reduce((sum, f) => sum + f.weight, 0)
const chanceOf = (weight: number) => `${Number(((weight / floorsTotal) * 100).toPrecision(2))}%`

function shout(text: string, length = 1500) {
  banner.value = { key: ++banners, text }
  clearTimeout(bannerTimer)
  bannerTimer = window.setTimeout(() => (banner.value = undefined), length)
}

function press() {
  if (state.value === 'spinning') {
    hurry = true
    plan()
  } else if (state.value === 'idle') void play()
}

function startReels() {
  landing = undefined
  hurry = false
  wins = []
  for (const reel of reels) {
    reel.spinning = true
    reel.length = 0
  }
  sound.tone(180, 420, 0.18, 0.12)
}

const land = (symbols: SymbolId[][]) =>
  new Promise<void>((done) => {
    landing = { symbols, done }
    plan()
  })

const count = (symbols: SymbolId[], symbol: SymbolId) => symbols.filter((s) => s === symbol).length
/** One more would start a bonus. */
const close = (wolves: number, hats: number) => !frames && (wolves >= WOLVES - 1 || hats === HATS - 1)

/** Decides when each reel stops. When a bonus is close, the next ones take their time. */
function plan() {
  if (!landing) return
  const quick = hurry || turbo.value
  let end = clock + (hurry ? 60 : quick ? 130 : 380)
  let wolves = 0
  let hats = 0
  reels.forEach((reel, i) => {
    const symbols = landing!.symbols[i]!
    if (reel.spinning) {
      end += hurry ? 70 : close(wolves, hats) ? 1100 : quick ? 80 : 210
      reel.from = reel.turned
      reel.length = end - clock
      reel.stopAt = end
      reel.to = Math.ceil(reel.turned + Math.max(3, (SPEED * reel.length) / 2))
      reel.faces = new Map([...reel.faces].filter(([index]) => index <= reel.turned + 1))
      for (const [index, symbol] of facesAt(symbols, reel.to)) reel.faces.set(index, symbol)
    }
    wolves += count(symbols, 'wolf')
    hats += count(symbols, 'hat')
  })
}

function toggleAuto() {
  auto.value = auto.value ? 0 : AUTO_SPINS
  if (auto.value && state.value === 'idle') void play()
}

/** Plays once, then keeps going while there are automatic spins left. */
async function play(buy?: Bought) {
  buying.value = showPays.value = false
  if (state.value !== 'idle') return
  if (!buy && auto.value) auto.value--
  await playOnce(buy)
  if (!auto.value) return
  await wait((wins.length ? 1000 : 350) / (turbo.value ? 2 : 1))
  if (auto.value && state.value === 'idle') void play()
}

async function playOnce(buy?: Bought) {
  sound.unlock()
  finishCount()
  error.value = ''
  banner.value = undefined
  state.value = 'spinning'
  sign = 'Good luck!'
  paid = bet.value
  const cost = costOf(paid, buy)
  tally.value -= cost
  startReels()
  emit('feel', 'light')
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const ask = () => props.api.spin(id, paid, buy)
  let result: Spin
  try {
    // The same id again can't be charged twice, so one quiet retry is safe.
    result = await ask().catch(() => new Promise((done) => setTimeout(done, 400)).then(ask))
  } catch (e) {
    error.value = (e as Error).message
    tally.value += cost
    auto.value = 0
    state.value = 'idle'
    for (const reel of reels) {
      reel.turned = Math.ceil(reel.turned)
      reel.spinning = false
    }
    return
  }
  const landed = result.reels.map((reel) => [...reel])
  for (const { spot, under } of result.thrown) landed[spot % 5]![Math.floor(spot / 5)] = under
  await land(landed)
  if (result.thrown.length) await throwHats(result)
  const { acts } = result
  const won = result.won - acts.reduce((sum, act) => sum + act.won, 0)
  showWins(result.wins, won)
  if (!acts.length) {
    if (won) celebrate(won)
    else sign = 'Spin again!'
    state.value = 'idle'
    return
  }
  state.value = 'bonus'
  hot = acts[0]!.kind === 'climb' ? 'wolf' : 'hat'
  shout(`${count(result.reels.flat(), hot)} ${hot === 'wolf' ? 'wolves' : 'hats'}!`, 1600)
  shake(box.value, 12)
  sound.win(true)
  sound.tone(90, 45, 0.8, 0.3, 'sawtooth')
  emit('feel', 'success')
  await wait(1700)
  finishCount()
  await playBonus(acts, cost)
  state.value = 'idle'
}

/** The builder pig throws his hats onto the reels. */
async function throwHats(result: Spin) {
  shout('Builder pig!', 1100)
  thrown = result.thrown.map((t) => t.spot)
  since = clock
  thrown.forEach((_, i) => sound.tone(500 + i * 90, 900 + i * 90, 0.16, 0.12, 'triangle', 0.1 + i * 0.1))
  emit('feel', 'success')
  await wait(1100)
  reels.forEach((reel, i) => (reel.faces = facesAt(result.reels[i]!, reel.turned)))
  thrown = []
  shake(box.value, 6)
  sound.tone(150, 60, 0.14, 0.3, 'square')
}

function showWins(list: Win[], won: number) {
  wins = list
  tense = -1
  if (!won) return
  tally.value += won
  counting = { to: won, at: clock, length: Math.min(1400, 300 + (won / paid) * 120) }
  ticks = 0
}
function finishCount() {
  if (counting) sign = `Win ${counting.to}`
  counting = undefined
}

function celebrate(won: number) {
  const times = won / paid
  if (times >= 10) {
    shout(times >= 50 ? 'Monster win!' : 'Big win!', 2200)
    confetti.value?.burst(0.5, 0.5, times >= 50 ? 320 : 200)
    shake(box.value, 14)
    sound.win(true)
    emit('feel', 'success')
  } else if (times > 1) {
    confetti.value?.burst(0.5, 0.55, 24 + times * 12)
    sound.win()
    emit('feel', 'success')
  }
}

async function playBonus(acts: Act[], cost: number) {
  hud = { total: 0, text: '' }
  const total = acts.reduce((sum, act) => sum + act.won, 0)
  for (const [i, act] of acts.entries()) {
    if (act.kind === 'climb') {
      if (i) {
        shout(`Combo ${acts.slice(0, i + 1).filter((a) => a.kind === 'climb').length}x!`, 1300)
        sound.win(true)
      }
      await playClimb(act)
    } else await playFeature(act)
    sound.hush()
  }
  hud.text = 'Total win'
  tally.value += total
  if (total >= Math.max(cost * 1.5, paid * 10)) celebrate(total)
  else {
    shout(`+${total}`, 1700)
    if (total > cost) {
      confetti.value?.burst(0.5, 0.4, 90)
      sound.win()
    }
    emit('feel', 'success')
  }
  await wait(2300)
  sign = `Win ${total}`
  hud = frames = hot = undefined
  wins = []
  if (rows !== 3) {
    rows = 3
    reels.forEach((reel) => reel.faces.clear())
  }
  stage = 'reels'
}

async function playClimb({ floor, won }: Extract<Act, { kind: 'climb' }>) {
  stage = 'climb'
  since = clock
  floorsPassed = 0
  climbing = { floor, length: 1500 + floor * 260 }
  hud!.text = 'How high will he climb?'
  await wait(climbing.length + 250)
  const { prize } = FLOORS[floor]!
  hud!.text = isFeature(prize) ? 'Let the pigs build!' : 'What a view!'
  hud!.total += won
  shout(isFeature(prize) ? `${FEATURE_NAMES[prize]}!` : typeof prize === 'number' ? `+${won}` : `${prize}! +${won}`, 1600)
  const big = isFeature(prize) || won >= paid * 20
  confetti.value?.burst(0.5, 0.4, won >= paid * 250 ? 400 : big ? 200 : 60)
  if (big) shake(box.value, 14)
  sound.win(big)
  emit('feel', 'success')
  await wait(1800)
}

async function playFeature({ kind, start, spins, houses }: Extract<Act, { houses: unknown }>) {
  stage = 'reels'
  hot = undefined
  wins = []
  frames = start.map(() => 0)
  builtAt = start.map(() => -9999)
  if (rows * 5 !== start.length) {
    rows = start.length / 5
    reels.forEach((reel) => reel.faces.clear())
  }
  sign = `${FEATURE_NAMES[kind]}!`
  let left = FREE_SPINS
  hud!.text = `${left} spins left`
  await wait(350)
  build(start)
  await wait(900)
  for (const spin of spins) {
    left--
    hud!.text = left ? `${left} spin${left > 1 ? 's' : ''} left` : 'Last spin!'
    sign = 'Hats build houses!'
    startReels()
    await wait(220)
    await land(spin.reels)
    build(spin.frames)
    if (spin.more) {
      left++
      hud!.text = `${left} spin${left > 1 ? 's' : ''} left`
      shout('+1 spin!', 900)
      sound.win()
    }
    wins = spin.wins
    if (spin.won) {
      hud!.total += spin.won
      sign = `Win ${spin.won}`
      sound.tick(Math.min(12, Math.round((spin.won / paid) * 4)), 0.12)
      if (spin.won > paid) {
        confetti.value?.burst(0.5, 0.6, Math.min(200, 20 + (spin.won / paid) * 15))
        sound.win(spin.won >= paid * 10)
      }
    }
    await wait(spin.more ? 1000 : spin.won ? 800 : 350)
  }

  // Huff and puff: straw first, brick last
  stage = 'houses'
  opened = new Map()
  hud!.text = 'Huff… and puff!'
  sound.tone(120, 420, 0.8, 0.12, 'sine')
  await wait(1000)
  const order = [...houses].sort((a, b) => frames![a.spot]! - frames![b.spot]!)
  for (const [i, { spot, prize, won }] of order.entries()) {
    const brick = frames[spot] === BRICK
    if (brick) {
      sound.heartbeat()
      await wait(420)
    }
    opened.set(spot, { text: prize === 'climb' ? 'Climb!' : typeof prize === 'number' ? `+${won}` : prize.toUpperCase(), at: clock })
    hud!.total += won
    sound.crowd(0.25)
    sound.tick(Math.min(i, 14), 0.13)
    emit('feel', 'light')
    if (brick) {
      shake(box.value, 6)
      confetti.value?.burst(0.5, 0.4, prize === 'climb' ? 200 : 30)
    }
    if (typeof prize === 'string') {
      shout(prize === 'climb' ? 'Climb again!' : `${prize}! +${won}`, 1300)
      sound.win(true)
      emit('feel', 'success')
      await wait(1100)
    }
    await wait(brick ? 480 : 190)
  }
  sound.crowd(0)
  await wait(700)
}

function build(next: number[]) {
  const changed = [...next.keys()].filter((spot) => next[spot] !== frames![spot])
  if (!changed.length) return
  const brick = changed.some((spot) => next[spot] === BRICK)
  for (const spot of changed) builtAt[spot] = clock
  frames = [...next]
  changed.forEach((spot, i) => sound.tone(240 * next[spot]!, 90, 0.09, 0.2, 'square', i * 0.05))
  if (brick) {
    sound.tick(10, 0.14)
    shake(box.value, 7)
  }
  emit('feel', brick ? 'success' : 'light')
}

function turnReels(dt: number) {
  let wolves = 0
  let hats = 0
  tense = -1
  reels.forEach((reel, i) => {
    const symbols = landing?.symbols[i] ?? []
    if (reel.spinning) {
      if (!landing || !reel.length) {
        reel.turned += SPEED * dt
        return
      }
      if (close(wolves, hats) && tense < 0 && !hurry) tense = i
      const t = Math.min(1, 1 - (reel.stopAt - clock) / reel.length)
      reel.turned = reel.from + (reel.to - reel.from) * (1 - (1 - t) ** 2)
      if (t < 1) return
      reel.turned = reel.to
      reel.spinning = false
      reel.landedAt = clock
      reel.faces = facesAt(symbols, reel.to)
      sound.tone(150, 60, 0.1, 0.24, 'sine')
      const special = count(symbols, 'wolf') * 2 + count(symbols, 'hat')
      if (special) sound.tick(3 + special + i, 0.12)
      if (count(symbols, 'wolf') && !frames) shake(box.value, 4)
      emit('feel', 'light')
    }
    wolves += count(symbols, 'wolf')
    hats += count(symbols, 'hat')
  })
  if (tense >= 0) {
    sign = wolves >= WOLVES - 1 ? 'One more wolf…' : 'One more hat…'
    sound.hum(180 + tense * 40 + Math.sin(clock / 60) * 14, 0.05)
    if (clock > nextBeat) {
      nextBeat = clock + 380
      sound.heartbeat()
      emit('feel', 'light')
    }
  } else sound.hush()
  if (landing && reels.every((reel) => !reel.spinning)) {
    const { done } = landing
    landing = undefined
    tense = -1
    sound.hush()
    done()
  }
}

function draw(now: number) {
  frame = requestAnimationFrame(draw)
  const dt = Math.min(50, Math.max(0, now - last))
  last = now
  clock += dt
  const due = waits.filter((w) => w.until <= clock)
  waits = waits.filter((w) => w.until > clock)
  due.forEach((w) => w.done())
  if (reels.some((reel) => reel.spinning)) turnReels(dt)
  if (counting) {
    const t = Math.min(1, (clock - counting.at) / counting.length)
    sign = `Win ${Math.round(counting.to * (1 - (1 - t) ** 2))}`
    if (t * 12 > ticks) sound.tick(ticks++, 0.05)
    if (t === 1) finishCount()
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
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  const view = [c, el.clientWidth, el.clientHeight, ratio, clock] as const
  if (stage === 'climb') {
    const t = Math.min(1, (clock - since) / climbing.length)
    const at = climbing.floor * (1 - (1 - t) ** 2.4)
    if (Math.round(at) > floorsPassed) {
      floorsPassed = Math.round(at)
      sound.tick(floorsPassed, 0.12)
      emit('feel', 'light')
    }
    drawClimb(...view, at, t === 1, paid, hud!)
  } else if (stage === 'houses') {
    const shown = new Map([...opened].map(([spot, o]) => [spot, { text: o.text, for: clock - o.at }]))
    drawHouses(...view, { levels: frames!, opened: shown }, hud!)
  } else {
    drawReels(...view, {
      rows,
      turned: reels.map((reel) => reel.turned),
      symbolAt: (reel, index) => reels[reel]!.faces.get(index) ?? blurAt(index * 7 + reel * 4),
      spinning: reels.map((reel) => reel.spinning),
      landedFor: reels.map((reel) => clock - reel.landedAt),
      tense,
      wins,
      hot,
      frames,
      builtFor: builtAt.map((at) => clock - at),
      thrown,
      throwing: (clock - since) / 1000,
      sign,
      hud,
    })
  }
}

function onHide() {
  if (!document.hidden) return
  sound.hush()
  // Don't spend coins for someone who isn't looking.
  auto.value = 0
}
onMounted(() => {
  frame = requestAnimationFrame(draw)
  document.addEventListener('visibilitychange', onHide)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  clearTimeout(bannerTimer)
  document.removeEventListener('visibilitychange', onHide)
  sound.close()
})
</script>

<template>
  <div
    class="flex h-svh touch-manipulation pb-[env(safe-area-inset-bottom)] flex-col overflow-hidden bg-white select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]"
  >
    <GameHeader :sound="sound">
      <slot name="header"><h1 class="py-2 text-center font-tusker-7600 text-3xl uppercase">Blow the Shack</h1></slot>
    </GameHeader>
    <div ref="box" class="relative min-h-0 flex-1 overflow-hidden border-y-[3px] border-black bg-[#0d1b46]">
      <canvas ref="canvas" class="absolute inset-0 block h-full w-full" role="img" aria-label="Slot machine"></canvas>
      <p
        class="absolute top-2 left-2 rounded-full border-[3px] border-black px-3 text-lg font-black tabular-nums"
        :class="tally > 0 ? 'bg-greeny' : tally < 0 ? 'bg-reddy' : 'bg-white'"
        aria-label="Up or down so far"
      >
        {{ tally > 0 ? `+${tally}` : tally }}
      </p>
      <p v-if="banner" :key="banner.key" class="pointer-events-none absolute inset-x-0 top-[38%] z-30 text-center" aria-live="polite">
        <span
          v-pop="banner.key"
          class="inline-block font-tusker-7600 leading-none text-yellowy uppercase [-webkit-text-stroke:12px_#000] [paint-order:stroke_fill]"
          :class="banner.text.length > 9 ? 'text-6xl' : 'text-8xl'"
          >{{ banner.text }}</span
        >
      </p>
      <ConfettiLayer ref="confetti" />
      <button
        v-if="state !== 'bonus'"
        type="button"
        class="absolute top-2 right-2 min-h-11 rounded-full border-[3px] border-black px-3 font-black"
        :class="turbo ? 'bg-yellowy' : 'bg-white'"
        :aria-pressed="turbo"
        @click="turbo = !turbo"
      >
        Turbo
      </button>
      <div v-if="buying" class="absolute inset-0 z-30 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-label="Buy a bonus" @click.self="buying = false">
        <div class="w-full max-w-xs rounded-2xl border-[3px] border-black bg-white p-3 text-center font-bold shadow-cartoon">
          <p class="font-tusker-7600 text-3xl uppercase">Buy a bonus?</p>
          <p class="text-sm">It can pay less than it costs.</p>
          <button type="button" class="mt-2 min-h-13 w-full rounded-xl border-[3px] border-black bg-yellowy text-lg font-black" @click="play('free')">
            Free spins for {{ costOf(bet, 'free') }}
          </button>
          <button type="button" class="mt-2 min-h-13 w-full rounded-xl border-[3px] border-black bg-pinky text-lg font-black" @click="play('climb')">
            Mansion climb for {{ costOf(bet, 'climb') }}
          </button>
          <button type="button" class="mt-1 min-h-11 w-full font-black" @click="buying = false">No thanks</button>
        </div>
      </div>
      <div v-if="showPays" class="absolute inset-0 z-40 overflow-y-auto overscroll-contain bg-white p-3 text-sm font-bold" role="dialog" aria-label="Prizes">
        <p>Match a symbol on 3 or more reels in a row from the left. Every way to do it pays. Prizes for a bet of {{ bet }}:</p>
        <ul class="mt-2 grid grid-cols-2 gap-1.5">
          <li v-for="(pays, id) in PAYS" :key="id" class="flex items-center gap-2 rounded-xl border-2 border-black px-1.5">
            <SymbolPicture :symbol="id" class="size-11 shrink-0" />
            <span class="text-xs leading-tight">
              <span v-for="(pay, i) in pays" :key="i" class="block">{{ i + 3 }}: {{ (pay * bet) / 10 }}</span>
            </span>
          </li>
        </ul>
        <p class="mt-2 flex items-center gap-2">
          <SymbolPicture symbol="wild" class="size-11 shrink-0" />
          <span>Wild: stands in for anything but hats and wolves.</span>
        </p>
        <p class="mt-2 flex items-center gap-2">
          <SymbolPicture symbol="hat" class="size-11 shrink-0" />
          <span>
            {{ HATS }} hats: {{ FREE_SPINS }} free spins. Each hat builds its spot from straw to wood to brick, and {{ MORE_HATS }} hats add a spin.
            Then the wolf blows every house down for the prizes inside. The builder pig can throw in extra hats.
          </span>
        </p>
        <p class="mt-2 flex items-center gap-2">
          <SymbolPicture symbol="wolf" class="size-11 shrink-0" />
          <span>{{ WOLVES }} wolves: climb the mansion. You win the floor where he stops. A brick house can send him up again.</span>
        </p>
        <p class="mt-2">Three floors start free spins of their own:</p>
        <ul class="list-disc pl-5">
          <li>{{ FEATURE_NAMES.touchUp }}: 2 to 5 reels start with straw.</li>
          <li>{{ FEATURE_NAMES.home }}: a fourth row, and 5 to 10 spots start with straw.</li>
          <li>{{ FEATURE_NAMES.mansions }}: every hat builds brick right away.</li>
        </ul>
        <p class="mt-2">Chance of stopping at each floor:</p>
        <ul class="grid grid-cols-2 gap-x-4 text-xs tabular-nums">
          <li v-for="floor in [...FLOORS].reverse()" :key="floor.prize" class="flex justify-between">
            <span class="capitalize">{{ prizeText(floor.prize, bet) }}</span><span>{{ chanceOf(floor.weight) }}</span>
          </li>
        </ul>
        <p class="mt-2 text-black/60">About 96% of the bets comes back over time. For bought bonuses, 94 to 96%.</p>
      </div>
    </div>

    <div class="mx-auto flex w-full max-w-sm shrink-0 flex-col gap-3 p-4 text-center">
      <p v-if="error" role="alert" class="font-bold text-red-700">{{ error }}</p>
      <div class="flex gap-2">
        <div class="grid flex-1 grid-cols-4 gap-2" role="group" aria-label="Your bet">
          <button
            v-for="coins in BETS"
            :key="coins"
            type="button"
            class="min-h-11 rounded-xl border-[3px] border-black font-black"
            :class="bet === coins ? 'bg-black text-white' : 'bg-white'"
            :aria-pressed="bet === coins"
            :disabled="state !== 'idle' || auto > 0"
            @click="bet = coins"
          >
            {{ coins }}
          </button>
        </div>
        <button
          type="button"
          class="min-h-11 rounded-xl border-[3px] border-black px-3 font-black"
          :class="showPays ? 'bg-yellowy' : 'bg-white'"
          :aria-expanded="showPays"
          @click="showPays = !showPays"
        >
          {{ showPays ? 'Close' : 'Prizes' }}
        </button>
      </div>
      <div class="flex h-20 gap-2">
        <button
          type="button"
          class="w-18 shrink-0 rounded-2xl border-[3px] border-black leading-tight font-black shadow-cartoon active:translate-y-0.5"
          :class="auto ? 'bg-reddy' : 'bg-white'"
          :aria-pressed="auto > 0"
          @click="toggleAuto"
        >
          <template v-if="auto"><span class="block text-2xl tabular-nums">{{ auto }}</span><span class="text-xs">Stop auto</span></template>
          <template v-else>Auto<span class="block text-xs">{{ AUTO_SPINS }} spins</span></template>
        </button>
        <button
          type="button"
          class="min-w-0 flex-1 rounded-2xl border-[3px] border-black font-tusker-7600 text-3xl uppercase shadow-cartoon active:translate-y-0.5 disabled:opacity-50"
          :class="state === 'spinning' ? 'bg-reddy' : 'bg-yellowy'"
          :disabled="state === 'bonus'"
          @click="press()"
        >
          {{ buttonText }}
        </button>
        <button
          type="button"
          class="w-18 shrink-0 rounded-2xl border-[3px] border-black bg-pinky leading-tight font-black shadow-cartoon active:translate-y-0.5 disabled:opacity-50"
          :disabled="state !== 'idle' || auto > 0"
          @click="buying = true"
        >
          Buy<span class="block text-xs">bonus</span>
        </button>
      </div>
    </div>
  </div>
</template>
