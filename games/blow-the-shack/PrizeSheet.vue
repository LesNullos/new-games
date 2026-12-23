<script setup lang="ts">
import { ref } from 'vue'
import { FLOORS, FREE_SPINS, HATS, isFeature, MORE_HATS, PAYS, WOLVES, worth } from './rules'
import type { FeatureKind, Jackpot, Prize } from './rules'
import { FEATURE_NAMES } from './scene'
import SymbolPicture from './SymbolPicture.vue'

const props = defineProps<{ bet: number }>()
defineEmits<{ close: [] }>()

const TABS = ['Symbols', 'Bonuses', 'Mansion'] as const
const tab = ref<(typeof TABS)[number]>('Symbols')

const HOUSES = [
  { name: 'Straw', color: '#ffc233' },
  { name: 'Wood', color: '#b9783f' },
  { name: 'Brick', color: '#d9513c' },
]
const PERKS: Record<FeatureKind, string> = {
  free: '',
  touchUp: 'Free spins, 2 to 5 reels start with straw',
  home: 'Free spins with a 4th row, 5 to 10 spots start with straw',
  mansions: 'Free spins, every hat builds brick',
}
const JACKPOT_COLORS: Record<Jackpot, string> = { grand: 'bg-gold', major: 'bg-pinky', minor: 'bg-bluey', mini: 'bg-greeny' }

const total = FLOORS.reduce((sum, f) => sum + f.weight, 0)
const coins = (n: number) => n.toLocaleString('en-CA')
const floors = [...FLOORS].reverse().map(({ prize, weight }) => {
  const feature = isFeature(prize)
  return {
    prize,
    name: feature ? FEATURE_NAMES[prize] : typeof prize === 'string' ? prize : '',
    perk: feature ? PERKS[prize] : '',
    won: feature ? '' : coins(worth(prize as Prize) * props.bet),
    color: feature ? 'bg-purpley' : typeof prize === 'string' ? JACKPOT_COLORS[prize as Jackpot] : 'bg-[#fff1cf]',
    chance: `${Number(((weight / total) * 100).toPrecision(2))}%`,
  }
})
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-end justify-center bg-black/60 lg:items-center" @click.self="$emit('close')">
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Prizes"
      class="flex h-[88svh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border-[3px] border-b-0 border-black bg-[#0d1b46] lg:h-[80svh] lg:rounded-b-3xl lg:border-b-[3px] text-white"
    >
      <div class="flex items-center justify-between px-4 pt-3">
        <div>
          <h2 class="font-tusker-7600 text-3xl leading-none text-yellowy uppercase [-webkit-text-stroke:6px_#000] [paint-order:stroke_fill]">Prizes</h2>
          <p class="text-sm font-bold">In coins, for a bet of {{ bet }}</p>
        </div>
        <button type="button" class="min-h-11 rounded-xl border-[3px] border-black bg-white px-4 font-black text-black" @click="$emit('close')">Close</button>
      </div>

      <div class="mx-4 mt-3 grid shrink-0 grid-cols-3 rounded-2xl border-[3px] border-black bg-black/40 p-1" role="tablist">
        <button
          v-for="name in TABS"
          :key="name"
          type="button"
          role="tab"
          class="min-h-11 rounded-xl font-black"
          :class="tab === name ? 'bg-yellowy text-black' : 'text-white'"
          :aria-selected="tab === name"
          @click="tab = name"
        >
          {{ name }}
        </button>
      </div>

      <div :key="tab" role="tabpanel" :aria-label="tab" class="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] font-bold">
        <template v-if="tab === 'Symbols'">
          <!-- The same wood and cream as the machine -->
          <div class="overflow-hidden rounded-2xl border-[3px] border-black bg-[#fff1cf] text-black ring-4 ring-[#8a4f2a] ring-inset">
            <table class="w-full table-fixed text-center tabular-nums">
              <thead class="bg-[#8a4f2a] text-white">
                <tr>
                  <th class="py-1.5 pl-3 text-left text-sm">Reels in a row</th>
                  <th v-for="n in 3" :key="n" class="w-[22%] font-tusker-7600 text-xl font-normal">{{ n + 2 }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(pays, id) in PAYS" :key="id" class="border-t-2 border-[#8a4f2a]/25 first:border-t-0">
                  <td class="py-0.5 pl-4"><SymbolPicture :symbol="id" class="size-11" /></td>
                  <td v-for="(pay, i) in pays" :key="i" :class="i === 2 ? 'font-tusker-7600 text-2xl' : 'text-lg'">{{ coins((pay * bet) / 10) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="mt-3 text-sm">Start from the left reel. Every way to line up a symbol pays.</p>
          <div class="mt-3 flex items-center gap-3">
            <SymbolPicture symbol="wild" class="size-14 shrink-0" />
            <p class="text-sm">The wild house stands in for any symbol except hats and wolves.</p>
          </div>
        </template>

        <template v-else-if="tab === 'Bonuses'">
          <section class="rounded-2xl border-[3px] border-black bg-[#fff1cf] p-3 text-black">
            <div class="flex items-center gap-3">
              <SymbolPicture symbol="hat" class="size-14 shrink-0" />
              <div>
                <h3 class="font-tusker-7600 text-2xl leading-none uppercase">{{ HATS }} hats</h3>
                <p>{{ FREE_SPINS }} free spins</p>
              </div>
            </div>
            <p class="mt-2 text-sm">Each hat upgrades the house on its spot:</p>
            <ol class="mt-1 grid grid-cols-3 gap-2 text-center text-sm">
              <li v-for="house in HOUSES" :key="house.name">
                <svg viewBox="0 0 60 48" class="mx-auto h-14" stroke="#000" stroke-width="3" stroke-linejoin="round" aria-hidden="true">
                  <path d="M10 22h40v23H10z" :fill="house.color" />
                  <path d="M4 23 30 4l26 19z" :fill="house.color" />
                  <path d="M25 31h10v14H25z" fill="#3a1d0c" />
                </svg>
                {{ house.name }}
              </li>
            </ol>
            <p class="mt-2 text-sm">Then the wolf blows them all down, and you win what's inside. Better houses hide bigger prizes.</p>
            <p class="mt-2 text-sm">{{ MORE_HATS }} hats in one free spin add another spin. The builder pig can throw in extra hats.</p>
          </section>
          <section class="mt-3 rounded-2xl border-[3px] border-black bg-pinky p-3 text-black">
            <div class="flex items-center gap-3">
              <SymbolPicture symbol="wolf" class="size-14 shrink-0" />
              <div>
                <h3 class="font-tusker-7600 text-2xl leading-none uppercase">{{ WOLVES }} wolves</h3>
                <p>Mansion climb</p>
              </div>
            </div>
            <p class="mt-2 text-sm">You win the floor where he stops. A brick house can hide another climb.</p>
            <button type="button" class="mt-2 min-h-11 w-full rounded-xl border-[3px] border-black bg-white font-black" @click="tab = 'Mansion'">See every floor</button>
          </section>
          <p class="mt-3 text-sm">About 96% of all bets comes back as prizes over time. For bought bonuses, 94 to 96%.</p>
        </template>

        <div v-else class="mx-auto max-w-sm">
          <!-- The mansion itself, from the roof to the ground -->
          <svg viewBox="0 0 320 64" class="block w-full" aria-hidden="true">
            <path d="M236 40V8h26v44" fill="#8a4f2a" stroke="#000" stroke-width="4" />
            <path d="M4 62 160 4l156 58z" fill="#c2452f" stroke="#000" stroke-width="4" stroke-linejoin="round" />
            <circle cx="160" cy="39" r="11" fill="#ffe927" stroke="#000" stroke-width="4" />
          </svg>
          <ol class="mx-3 border-x-4 border-black text-black" aria-label="Floors, from the top, with the chance of stopping there">
            <li
              v-for="floor in floors"
              :key="floor.prize"
              class="flex items-center gap-2 border-b-[3px] border-black px-3"
              :class="[floor.color, floor.name ? 'min-h-12 py-1' : 'h-9']"
            >
              <span class="min-w-0 flex-1 leading-tight">
                <span v-if="floor.name" class="block font-tusker-7600 text-xl leading-none uppercase">{{ floor.name }}</span>
                <span v-if="floor.perk" class="block text-xs">{{ floor.perk }}</span>
                <span v-if="!floor.name" class="text-lg tabular-nums">{{ floor.won }}</span>
              </span>
              <span v-if="floor.name && floor.won" class="font-tusker-7600 text-2xl leading-none tabular-nums">{{ floor.won }}</span>
              <span class="w-14 text-right text-sm tabular-nums">{{ floor.chance }}</span>
            </li>
          </ol>
          <div class="h-3 rounded-sm border-[3px] border-black bg-[#2f7d5b]"></div>
          <p class="mt-2 text-sm">On the right: the chance he stops on that floor.</p>
        </div>
      </div>
    </div>
  </div>
</template>
