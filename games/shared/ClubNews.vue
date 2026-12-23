<script setup lang="ts">
import { ref, watch } from 'vue'
import { REACTIONS, type Club, type Reaction } from './club'
import { drawCard, shareCard } from './shareCard'

// The week, my records and everyone's big wins.
const props = defineProps<{ club: Club }>()

const error = ref('')
const card = ref<File>()
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

async function run(call: Promise<void>) {
  error.value = ''
  await call.catch((e: Error) => (error.value = e.message))
}
const react = (id: number, reaction: Reaction) => run(props.club.react(id, reaction))

watch(
  () => props.club.data?.best?.id,
  async () => {
    const best = props.club.data?.best
    card.value = best && (await drawCard(best))
  },
  { immediate: true },
)
</script>

<template>
  <div v-if="club.data">
    <p v-if="club.data.lastWeek" class="text-sm font-bold">
      Last week: 👑 {{ club.data.lastWeek.best ?? 'nobody' }}, 🤡 {{ club.data.lastWeek.worst ?? 'nobody' }}
    </p>
    <ol class="mt-2 space-y-1">
      <li
        v-for="(row, i) in club.data.week"
        :key="i"
        class="flex justify-between rounded-xl border-2 border-black px-3 py-1 font-black"
        :class="row.mine ? 'bg-yellowy' : 'bg-white'"
      >
        <span class="truncate">
          {{ i === 0 && row.profit > 0 ? '👑' : i === club.data.week.length - 1 && row.profit < 0 ? '🤡' : `${i + 1}.` }}
          {{ row.mine ? 'You' : row.name }}
        </span>
        <span class="tabular-nums" :class="row.profit > 0 ? 'text-emerald-700' : row.profit < 0 ? 'text-red-700' : ''">{{ signed(row.profit) }}</span>
      </li>
      <li v-if="!club.data.week.length" class="font-bold">Nobody has played yet. The crown is free!</li>
    </ol>

    <button
      v-if="club.data.best && card"
      type="button"
      class="mt-3 min-h-12 w-full rounded-xl border-[3px] border-black bg-pinky font-black shadow-cartoon active:translate-y-0.5"
      @click="shareCard(card)"
    >
      Share my best win: {{ club.data.best.text }}, +{{ club.data.best.won }}
    </button>

    <template v-if="Object.keys(club.records).length">
      <h2 class="mt-4 font-tusker-7600 text-2xl uppercase">My records</h2>
      <ul class="space-y-1">
        <li v-for="(record, title) in club.records" :key="title" class="flex items-center gap-2 rounded-xl border-2 border-black px-3 py-1 text-sm font-bold">
          <span class="min-w-0 flex-1 truncate">{{ title }}</span>
          <span v-if="record.bestStreak > 1">{{ record.bestStreak }} wins in a row</span>
          <span class="min-w-14 text-right font-tusker-7600 text-xl leading-none">{{ record.text || 'No win yet' }}</span>
        </li>
      </ul>
    </template>

    <h2 class="mt-4 font-tusker-7600 text-2xl uppercase">Big wins</h2>
    <ul class="space-y-1">
      <li v-for="win in club.data.wins" :key="win.id" class="flex items-center gap-2 rounded-xl border-2 border-black pl-3 text-sm font-bold">
        <span class="min-w-0 flex-1 py-1 leading-tight">
          <span class="block truncate">{{ win.mine ? 'You' : win.name }}: {{ win.text }} on {{ win.game }}</span>
          <span class="text-emerald-700">+{{ win.won }}</span>
        </span>
        <button
          v-for="r in REACTIONS"
          :key="r"
          type="button"
          class="min-h-11 min-w-11 rounded-lg disabled:opacity-60"
          :class="win.reactions[r].includes('You') && 'bg-yellowy'"
          :disabled="win.mine"
          :aria-label="`${r} from ${win.reactions[r].join(', ') || 'nobody'}`"
          @click="react(win.id, r)"
        >
          {{ r }}{{ win.reactions[r].length || '' }}
        </button>
      </li>
      <li v-if="!club.data.wins.length" class="font-bold">No big wins yet.</li>
    </ul>

    <p v-if="error" role="alert" class="mt-2 font-bold text-red-700">{{ error }}</p>
  </div>
</template>
