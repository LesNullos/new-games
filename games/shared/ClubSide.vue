<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useClub } from './club'
import ClubNews from './ClubNews.vue'

// On a computer, the club stays open next to the game. Phones open it with the button at the top.
defineProps<{ /** What the keyboard does, such as "Space to spin". */ keys: string }>()
const club = useClub()
const query = window.matchMedia('(min-width: 64rem)')
const wide = ref(query.matches)
const update = () => (wide.value = query.matches)
onMounted(() => query.addEventListener('change', update))
onBeforeUnmount(() => query.removeEventListener('change', update))
</script>

<template>
  <div v-if="wide" class="col-start-2 row-start-3 flex min-h-0 flex-col bg-white">
    <section v-if="club?.data" class="mx-4 min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl border-[3px] border-black p-3" aria-label="The club">
      <h2 class="font-tusker-7600 text-2xl uppercase">This week</h2>
      <ClubNews :club="club" />
    </section>
    <p class="mt-auto pt-2 text-center text-sm font-bold text-black/60">{{ keys }}</p>
  </div>
</template>
