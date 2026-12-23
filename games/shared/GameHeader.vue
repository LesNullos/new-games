<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import type { Sound } from './sound'
import SoundButton from './SoundButton.vue'

// The top row of every game, so the sound button is always in the same spot.
defineProps<{ sound: Sound }>()

// Safari only shows pressed buttons if something listens for touches.
const listen = () => {}
onMounted(() => document.addEventListener('touchstart', listen, { passive: true }))
onBeforeUnmount(() => document.removeEventListener('touchstart', listen))
</script>

<template>
  <div class="relative shrink-0">
    <slot />
    <SoundButton :sound="sound" class="absolute top-1/2 right-2 z-30 -translate-y-1/2" />
  </div>
</template>
