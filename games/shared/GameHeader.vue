<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { POT_ODDS, REACTIONS, useClub, type ClubWin, type PlayRecord, type Reaction } from './club'
import ClubSheet from './ClubSheet.vue'
import ConfettiLayer from './ConfettiLayer.vue'
import { vPop } from './fx'
import type { Sound } from './sound'
import SoundButton from './SoundButton.vue'

// The top of every game: the sound button is always in the same spot, with coins and the jackpot below.
const props = defineProps<{
  sound: Sound
  game: { id: string; title: string }
  /** Shown the first time. */
  howTo: string[]
  /** No pop-ups right now. */
  quiet?: boolean
}>()

const club = useClub()
const sheet = ref(false)
const confetti = ref<InstanceType<typeof ConfettiLayer>>()
const toast = ref<{ key: number; text: string; win?: ClubWin; best?: boolean }>()
const jackpot = ref<{ text: string; won: number }>()
let toastTimer = 0
let jackpotTimer = 0
let toasts = 0
let lastWin: number | undefined
let lastJackpot: number | undefined
let cheers = new Set<string>()

const SEEN = `nullos.games.seen.${props.game.id}`
const intro = ref(localStorage.getItem(SEEN) !== '1')
function start() {
  props.sound.unlock()
  localStorage.setItem(SEEN, '1')
  intro.value = false
}

function show(text: string, win?: ClubWin, best = false) {
  if (props.quiet || sheet.value || intro.value) return
  toast.value = { key: ++toasts, text, win, best }
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => (toast.value = undefined), 4500)
  props.sound.tone(880, 1175, 0.12, 0.05)
}
const oneIn = (bet: number) => `1 in ${(POT_ODDS / bet).toLocaleString('en-CA')}`
function explainPot() {
  show(`Every slot spin and Plinko ball can win it. Bet 10: ${oneIn(10)}. Bet 100: ${oneIn(100)}.`)
}
function react(reaction: Reaction) {
  const { win } = toast.value!
  toast.value = undefined
  void club!.react(win!.id, reaction).catch(() => {})
}

const news = computed(() => club?.data)
watch(news, (data) => {
  if (!data) return
  const fresh = data.wins.find((w) => !w.mine && w.id > (lastWin ?? Infinity))
  if (fresh) show(`${fresh.name} hit ${fresh.text} on ${fresh.game}! +${fresh.won}`, fresh)
  lastWin = Math.max(lastWin ?? 0, ...data.wins.map((w) => w.id))

  const mine = data.wins.filter((w) => w.mine)
  const now = mine.flatMap((w) => REACTIONS.flatMap((r) => w.reactions[r].map((name) => ({ key: `${w.id} ${r} ${name}`, text: `${name} ${r} your ${w.text}` }))))
  const cheer = now.find((n) => !cheers.has(n.key))
  if (cheer && lastJackpot !== undefined) show(cheer.text)
  cheers = new Set(now.map((n) => n.key))
})
// Waits for a quiet moment to pass, and my own waits until the reels have stopped.
watch([news, () => club?.pending, () => props.quiet], () => {
  const hit = news.value?.jackpot
  if (!news.value) return
  if (lastJackpot === undefined) lastJackpot = hit?.id ?? 0
  if (!hit || hit.id === lastJackpot || props.quiet || (hit.mine && club!.pending)) return
  lastJackpot = hit.id
  jackpot.value = { text: hit.mine ? 'You hit the jackpot!' : `${hit.name} hit the jackpot!`, won: hit.won }
  toast.value = undefined
  props.sound.win(true)
  confetti.value?.burst(0.5, 0.4, 400)
  clearTimeout(jackpotTimer)
  jackpotTimer = window.setTimeout(() => (jackpot.value = undefined), 5000)
})

const record = computed(() => club?.records[props.game.title])
let known: PlayRecord | undefined
let ready = false
// Holds the news until there's room to show it.
watch(
  [record, news, () => props.quiet, sheet, intro],
  () => {
    if (!news.value) return
    const now = record.value
    if (!ready) {
      ready = true
      known = now
    }
    if (!now || props.quiet || sheet.value || intro.value) return
    const { best, streak } = known ?? { best: 0, streak: 0 }
    known = now
    const streaks = [3, 5, 10, 15, 20, 25, 30]
    if (best && now.best > best) {
      show(`New best: ${now.text}!`, undefined, true)
      confetti.value?.burst(0.5, 0.2, 90)
    } else if (streaks.some((n) => n > streak && n <= now.streak)) show(`${now.streak} wins in a row!`, undefined, true)
  },
  { immediate: true },
)

// Safari only shows pressed buttons if something listens for touches.
const listen = () => {}

// Keyboards press the button marked with that key, such as data-key="Space". Buttons reached with Tab still work as usual.
const target = (e: KeyboardEvent) =>
  e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role=dialog]') || (document.activeElement ?? document.body) !== document.body
    ? null
    : document.querySelector<HTMLElement>(`[data-key="${CSS.escape(e.code)}"]`)
function onKey(e: KeyboardEvent) {
  const el = target(e)
  if (!el) return
  e.preventDefault()
  if (e.repeat) return
  if (el instanceof HTMLButtonElement) el.click()
  else el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))
}
/** A clicked button would keep the keyboard for itself. */
const letGo = (e: MouseEvent) => {
  if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur()
}
let stop: (() => void) | undefined
onMounted(() => {
  document.addEventListener('touchstart', listen, { passive: true })
  document.addEventListener('keydown', onKey)
  document.addEventListener('click', letGo)
  stop = club?.watch()
})
onBeforeUnmount(() => {
  document.removeEventListener('touchstart', listen)
  document.removeEventListener('keydown', onKey)
  document.removeEventListener('click', letGo)
  clearTimeout(toastTimer)
  clearTimeout(jackpotTimer)
  stop?.()
})
</script>

<template>
  <div class="relative z-50 shrink-0 lg:col-start-2 lg:row-start-1 lg:bg-white">
    <div class="relative">
      <slot />
      <SoundButton :sound="sound" class="absolute top-1/2 right-2 -translate-y-1/2" />
    </div>
    <div v-if="club?.data" class="flex h-11 items-center gap-2 px-2 pb-1">
      <p class="flex items-center gap-1.5 rounded-full border-[3px] border-black bg-white py-0.5 pr-3 pl-1 font-black tabular-nums" aria-label="My coins">
        <span class="size-5 rounded-full border-2 border-black bg-gold" aria-hidden="true"></span>{{ club.coins.toLocaleString('en-CA') }}
      </p>
      <p
        v-if="record && record.streak > 1"
        v-pop="record.streak"
        class="-ml-1 shrink-0 text-sm font-black tabular-nums"
        :aria-label="`${record.streak} wins in a row`"
      >
        🔥{{ record.streak }}
      </p>
      <button
        v-pop="club.data.pot"
        type="button"
        class="relative min-w-0 flex-1 rounded-full border-[3px] border-black bg-pinky py-0.5 text-center text-sm leading-6 font-black tabular-nums after:absolute after:-inset-y-2 after:inset-x-0"
        @click="explainPot"
      >
        <span class="block truncate">Jackpot {{ club.data.pot.toLocaleString('en-CA') }}</span>
      </button>
      <button type="button" class="relative rounded-full border-[3px] border-black bg-yellowy px-3 py-0.5 text-sm leading-6 font-black after:absolute after:-inset-2 lg:hidden" @click="sheet = true">
        👑 Club
      </button>
      <button type="button" class="hidden rounded-full border-[3px] border-black bg-yellowy px-3 py-0.5 text-sm leading-6 font-black lg:block" @click="intro = true">
        How to play
      </button>
    </div>

    <div v-if="toast" :key="toast.key" v-pop="toast.key" class="absolute inset-x-2 top-full mt-1 flex items-center gap-1 rounded-2xl border-[3px] border-black pl-3 shadow-cartoon" :class="toast.best ? 'bg-yellowy' : 'bg-white'" role="status">
      <span class="min-w-0 flex-1 py-2 leading-tight" :class="toast.best ? 'pr-3 text-center font-tusker-7600 text-2xl uppercase' : 'text-sm font-black'">{{ toast.text }}</span>
      <template v-if="toast.win">
        <button v-for="r in REACTIONS" :key="r" type="button" class="size-11 text-2xl" :aria-label="`React ${r}`" @click="react(r)">{{ r }}</button>
      </template>
    </div>

    <div class="pointer-events-none fixed inset-0 z-50">
      <div v-if="jackpot" class="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-center font-tusker-7600 text-yellowy uppercase [-webkit-text-stroke:10px_#000] [paint-order:stroke_fill]" role="status">
        <span v-pop="jackpot.won" class="text-5xl">{{ jackpot.text }}</span>
        <span v-pop="jackpot.won" class="text-8xl">+{{ jackpot.won }}</span>
      </div>
      <ConfettiLayer ref="confetti" />
    </div>

    <ClubSheet v-if="sheet && club" :club="club" @close="sheet = false" @how-to="((sheet = false), (intro = true))" />

    <div v-if="intro" class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-5">
      <div role="dialog" aria-label="How to play" class="w-full max-w-sm rounded-2xl border-[3px] border-black bg-white p-5 text-center shadow-cartoon">
        <h2 class="font-tusker-7600 text-3xl uppercase">How to play</h2>
        <ol class="mt-2 space-y-2 text-left font-bold">
          <li v-for="(line, i) in howTo" :key="i" class="flex gap-3">
            <span class="font-tusker-7600 text-2xl leading-none">{{ i + 1 }}</span><span>{{ line }}</span>
          </li>
        </ol>
        <button type="button" class="mt-4 min-h-14 w-full rounded-2xl border-[3px] border-black bg-yellowy text-xl font-black shadow-cartoon active:translate-y-0.5" @click="start">
          Let's go!
        </button>
      </div>
    </div>
  </div>
</template>
