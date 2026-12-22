import type { Directive } from 'vue'

/** True when the phone asks for less motion. */
export const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function shake(el: Element | null | undefined, power = 8) {
  if (!el || isCalm()) return
  const steps = Array.from({ length: 9 }, (_, i) => {
    const left = power * (1 - i / 8)
    return { transform: `translate(${(i % 2 ? 1 : -1) * left}px, ${(i % 3 ? 0.5 : -0.5) * left}px)` }
  })
  el.animate(steps, { duration: 380 })
}

export function pop(el: Element | null | undefined, from = 0.5) {
  if (!el || isCalm()) return
  el.animate(
    [{ transform: `scale(${from})` }, { transform: 'scale(1.18)', offset: 0.55 }, { transform: 'scale(1)' }],
    { duration: 320, easing: 'ease-out' },
  )
}

/** `v-pop="value"` bounces an element in, and again each time the value changes. */
export const vPop: Directive<Element, unknown> = {
  mounted: (el) => pop(el),
  updated: (el, { value, oldValue }) => {
    if (value !== oldValue) pop(el, 0.8)
  },
}
