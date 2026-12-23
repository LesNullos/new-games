<script setup lang="ts">
import { computed, provide, ref } from 'vue'
import BlowTheShackPage from '../games/blow-the-shack/BlowTheShackPage.vue'
import { game as shack } from '../games/blow-the-shack/game'
import { game as crash } from '../games/nullo-crash/game'
import NulloCrashPage from '../games/nullo-crash/NulloCrashPage.vue'
import { game as plinko } from '../games/plinko/game'
import PlinkoPage from '../games/plinko/PlinkoPage.vue'
import { game as street } from '../games/shack-street/game'
import ShackStreetPage from '../games/shack-street/ShackStreetPage.vue'
import { game as split } from '../games/split-the-g/game'
import SplitTheGPage from '../games/split-the-g/SplitTheGPage.vue'
import { CLUB, createClub, type ClubApi } from '../games/shared/club'
import { connect, me } from './client'

const games = [
  { ...split, page: SplitTheGPage, api: connect(split.id) },
  { ...crash, page: NulloCrashPage, api: connect(crash.id) },
  { ...shack, page: BlowTheShackPage, api: connect(shack.id) },
  { ...street, page: ShackStreetPage, api: connect(street.id) },
  { ...plinko, page: PlinkoPage, api: connect(plinko.id) },
]
const menu = connect<{ skipDay(): Promise<void>; refill(): Promise<void> }>('menu')
provide(CLUB, createClub(connect<ClubApi>('club')))
const refilled = ref(false)
async function refill() {
  await menu.refill()
  refilled.value = true
}
const skipped = ref(false)
async function skipDay() {
  await menu.skipDay()
  skipped.value = true
}

const hash = ref(location.hash)
window.addEventListener('hashchange', () => (hash.value = location.hash))
const current = computed(() => games.find((g) => `#${g.route}` === hash.value))
</script>

<template>
  <component :is="current.page" v-if="current" :key="current.id" :api="current.api as any">
    <template #header>
      <header class="flex items-center px-2 py-2">
        <a href="#" class="flex min-h-11 w-16 items-center font-black" aria-label="Back to the games">← Back</a>
        <h1 class="flex-1 text-center font-tusker-7600 text-2xl uppercase">{{ current.title }}</h1>
        <span class="w-16"></span>
      </header>
    </template>
  </component>
  <main v-else class="mx-auto flex max-w-sm flex-col gap-3 p-4">
    <h1 class="text-center font-tusker-7600 text-4xl uppercase">Playground</h1>
    <p class="text-center font-bold">You're {{ me.name }}. Open this on another phone or tab to play together. Coins are fake.</p>
    <a
      v-for="g in games"
      :key="g.id"
      :href="`#${g.route}`"
      class="rounded-2xl border-[3px] border-black bg-yellowy p-4 text-center text-lg font-black shadow-cartoon"
      >{{ g.title }}</a
    >
    <button type="button" class="min-h-11 font-bold underline" @click="refill">
      {{ refilled ? 'You have at least 1000 coins again' : 'Out of coins? Back to 1000' }}
    </button>
    <button type="button" class="min-h-11 font-bold underline" @click="skipDay">
      {{ skipped ? 'It\'s a new day! Skip another?' : 'Split the G: skip to tomorrow' }}
    </button>
  </main>
</template>
