<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { picture } from './art'
import type { SymbolId } from './rules'

const props = defineProps<{ symbol: SymbolId }>()
const canvas = ref<HTMLCanvasElement>()
onMounted(() => canvas.value?.getContext('2d')?.drawImage(picture(props.symbol, 96), 0, 0))
</script>

<template>
  <canvas ref="canvas" width="96" height="96" aria-hidden="true"></canvas>
</template>
