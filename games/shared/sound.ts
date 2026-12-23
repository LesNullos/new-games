const KEY = 'nullos.games.muted'

/** Small made-up sounds, so there are no files to load. Call `unlock` from a tap: iPhones need one to allow sound. */
export function createSound() {
  let audio: AudioContext | undefined
  let engine: { osc: OscillatorNode; gain: GainNode } | undefined
  let crowdGain: GainNode | undefined
  let muted = localStorage.getItem(KEY) === '1'

  const ready = () => (audio && !muted && !document.hidden && audio.state === 'running' ? audio : undefined)

  function tone(from: number, to: number, length: number, volume = 0.12, type: OscillatorType = 'triangle', delay = 0) {
    const out = ready()
    if (!out) return
    const at = out.currentTime + delay
    const osc = out.createOscillator()
    const gain = out.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(from, at)
    osc.frequency.exponentialRampToValueAtTime(to, at + length)
    gain.gain.setValueAtTime(volume, at)
    gain.gain.exponentialRampToValueAtTime(0.001, at + length)
    osc.connect(gain).connect(out.destination)
    osc.start(at)
    osc.stop(at + length)
  }

  function hush() {
    if (audio && crowdGain) crowdGain.gain.setTargetAtTime(0, audio.currentTime, 0.15)
    if (!audio || !engine) return
    engine.gain.gain.setTargetAtTime(0, audio.currentTime, 0.03)
    engine.osc.stop(audio.currentTime + 0.3)
    engine = undefined
  }

  /** iPhones pause sound during calls and app switches. Wake it up on the way back. */
  const wake = () => {
    if (!document.hidden && audio && audio.state !== 'running') void audio.resume().catch(() => {})
  }
  document.addEventListener('visibilitychange', wake)

  return {
    get muted() {
      return muted
    },
    set muted(value: boolean) {
      muted = value
      localStorage.setItem(KEY, value ? '1' : '0')
      if (muted) hush()
    },
    unlock() {
      if (!audio) {
        // Safari: play along with the player's own music instead of stopping it
        const session = (navigator as { audioSession?: { type: string } }).audioSession
        if (session) session.type = 'ambient'
        audio = new AudioContext()
      }
      if (audio.state !== 'running') void audio.resume().catch(() => {})
    },
    tone,
    /** A steady note. Call it every frame to bend it, and `hush` to stop it. */
    hum(frequency: number, volume = 0.05) {
      const out = ready()
      if (!out) return
      if (!engine) {
        const osc = out.createOscillator()
        const gain = out.createGain()
        osc.type = 'triangle'
        gain.gain.value = 0
        osc.connect(gain).connect(out.destination)
        osc.start()
        engine = { osc, gain }
      }
      engine.osc.frequency.setTargetAtTime(frequency, out.currentTime, 0.05)
      engine.gain.gain.setTargetAtTime(volume, out.currentTime, 0.1)
    },
    /** A cheering crowd. Call it with a new volume whenever it changes; `hush` quiets it. */
    crowd(volume: number) {
      const out = ready()
      if (!out) return
      if (!crowdGain) {
        const buffer = out.createBuffer(1, out.sampleRate * 2, out.sampleRate)
        const data = buffer.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
        const source = out.createBufferSource()
        source.buffer = buffer
        source.loop = true
        const filter = out.createBiquadFilter()
        filter.type = 'bandpass'
        filter.frequency.value = 900
        filter.Q.value = 0.6
        crowdGain = out.createGain()
        crowdGain.gain.value = 0
        source.connect(filter).connect(crowdGain).connect(out.destination)
        source.start()
      }
      crowdGain.gain.setTargetAtTime(volume, out.currentTime, 0.2)
    },
    hush,
    /** Climbs one step of a happy scale each time. */
    tick: (step: number, volume = 0.1) => tone(440 * 1.0905 ** step, 560 * 1.0905 ** step, 0.09, volume),
    heartbeat() {
      tone(70, 45, 0.14, 0.3, 'sine')
      tone(60, 40, 0.16, 0.25, 'sine', 0.18)
    },
    win(big = false) {
      hush()
      const notes = big ? [523, 659, 784, 1047, 1319, 1568, 2093] : [523, 659, 784, 1047]
      notes.forEach((f, i) => tone(f, f, 0.28, 0.13, 'triangle', i * 0.07))
    },
    lose() {
      hush()
      tone(320, 35, 0.7, 0.2, 'sawtooth')
    },
    close() {
      hush()
      document.removeEventListener('visibilitychange', wake)
      void audio?.close().catch(() => {})
      audio = crowdGain = undefined
    },
  }
}

export type Sound = ReturnType<typeof createSound>
