<script setup lang="ts">
import type { Club } from './club'
import ClubNews from './ClubNews.vue'

defineProps<{ club: Club }>()
defineEmits<{ close: []; howTo: [] }>()
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-end justify-center bg-black/60 lg:items-center" @click.self="$emit('close')">
    <div
      v-if="club.data"
      role="dialog"
      aria-label="The club"
      class="max-h-[88svh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border-[3px] border-b-0 border-black bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
    >
      <div class="flex items-center justify-between">
        <h2 class="font-tusker-7600 text-3xl uppercase">This week</h2>
        <button type="button" class="min-h-11 rounded-xl border-[3px] border-black px-4 font-black" @click="$emit('close')">Close</button>
      </div>
      <ClubNews :club="club" />
      <button type="button" class="mt-3 min-h-11 w-full font-black underline" @click="$emit('howTo')">How to play</button>
    </div>
  </div>
</template>
