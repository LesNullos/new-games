import { stockOf } from './rules'

const UP = [
  'signs a deal with Costco',
  'finds $40 in an old coat',
  'gets a like from a celebrity',
  'is "basically free money", says a cousin',
  'invents a second flavour',
  'wins Employee of the Month',
]
const DOWN = [
  'boss seen crying in the parking lot',
  'forgot to pay the wifi',
  'factory is full of raccoons',
  'loses a lawsuit against a duck',
  'was a shed all along',
  'sends "u up?" to every investor',
]

/** The headline for a big jump: the same on every phone. */
export function headline(day: number, tick: number, up: boolean) {
  const list = up ? UP : DOWN
  return `${stockOf(day).ticker} ${list[(day * 7 + tick * 5) % list.length]}`
}
