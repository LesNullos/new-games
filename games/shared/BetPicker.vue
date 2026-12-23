<script setup lang="ts">
import { ref } from 'vue'
import { useClub } from './club'

// The row of bets, the same in every game. With `autos`, a button on the right swaps the row for those choices.
defineProps<{
  bets: number[]
  disabled?: boolean
  autos?: number[]
  /** Such as 2x or +25%. */
  autoText?: (value: number) => string
  /** What the choices mean, for screen readers. */
  autoLabel?: string
}>()
const bet = defineModel<number>({ required: true })
/** 0 is off. */
const auto = defineModel<number>('auto', { default: 0 })

const club = useClub()
const choosing = ref(false)
function choose(value: number) {
  auto.value = value
  choosing.value = false
}
</script>

<template>
  <div class="flex gap-2">
    <div v-if="choosing" class="grid flex-1 auto-cols-fr grid-flow-col gap-1.5" role="group" :aria-label="autoLabel">
      <button
        v-for="value in [0, ...autos!]"
        :key="value"
        type="button"
        class="min-h-11 rounded-full border-[3px] border-black text-sm font-black"
        :class="auto === value ? 'bg-black text-white' : 'bg-white'"
        :aria-pressed="auto === value"
        @click="choose(value)"
      >
        {{ value ? autoText!(value) : 'Off' }}
      </button>
    </div>
    <template v-else>
      <div class="grid flex-1 grid-cols-4 gap-2" role="group" aria-label="Your bet">
        <button
          v-for="coins in bets"
          :key="coins"
          type="button"
          class="min-h-11 rounded-xl border-[3px] border-black font-black"
          :class="[bet === coins ? 'bg-black text-white' : 'bg-white', club?.data && club.coins < coins && 'opacity-40']"
          :aria-pressed="bet === coins"
          :disabled="disabled"
          @click="bet = coins"
        >
          {{ coins }}
        </button>
      </div>
      <button
        v-if="autos"
        type="button"
        class="min-h-11 w-20 rounded-full border-[3px] border-black text-sm leading-tight font-black"
        :class="auto ? 'bg-greeny' : 'bg-white'"
        :disabled="disabled"
        @click="choosing = true"
      >
        Auto<br />{{ auto ? autoText!(auto) : 'off' }}
      </button>
      <slot />
    </template>
  </div>
</template>
