<script setup lang="ts">
defineProps<{ text: string }>()
</script>

<template>
  <!-- Floats above the controls (their box must be `relative`), so no button moves under a thumb -->
  <p
    v-if="text"
    role="alert"
    class="pointer-events-none absolute inset-x-0 bottom-full z-40 mx-auto mb-3 w-fit max-w-[92%] rounded-2xl border-[3px] border-black bg-white px-4 py-1.5 text-center font-black text-red-700 shadow-cartoon"
  >
    {{ text }}
  </p>
</template>
