<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { Runner } from './game'
import { drawRoo } from './scene'

const props = defineProps<{ runner: Runner }>()
const canvas = ref<HTMLCanvasElement>()

onMounted(() => {
  const paint = () => {
    const c = canvas.value?.getContext('2d')
    if (!c) return
    c.clearRect(0, 0, 160, 160)
    drawRoo(c, 84, 148, 86, props.runner, 0.5, 0)
  }
  paint()
  if (props.runner.picture) {
    const image = new Image()
    // The drawing keeps its own copy: give it a moment to be ready too.
    image.onload = () => setTimeout(paint, 60)
    image.src = props.runner.picture
  }
})
</script>

<template>
  <canvas ref="canvas" width="160" height="160" aria-hidden="true"></canvas>
</template>
