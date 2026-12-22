<script setup lang="ts">
import { ref } from 'vue'
import type { Sound } from './sound'

const props = defineProps<{ sound: Sound }>()
const muted = ref(props.sound.muted)

function toggle() {
  props.sound.unlock()
  muted.value = props.sound.muted = !muted.value
}
</script>

<template>
  <button
    type="button"
    class="flex size-11 items-center justify-center rounded-full border-[3px] border-black bg-white"
    :aria-pressed="!muted"
    aria-label="Sound"
    @click="toggle"
  >
    <svg viewBox="0 0 24 24" class="size-6" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" />
      <path :d="muted ? 'm17 9 5 6m0-6-5 6' : 'M17 9a4 4 0 0 1 0 6m2.5-8.5a8 8 0 0 1 0 11'" />
    </svg>
  </button>
</template>
