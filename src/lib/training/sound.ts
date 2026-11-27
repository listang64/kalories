let context: AudioContext | null = null

export function unlockSound() {
  const session = (navigator as { audioSession?: { type: string } }).audioSession
  if (session) session.type = 'playback'
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume()
}

function tone(frequency: number, start: number, length: number, volume: number, type: OscillatorType) {
  if (!context) return
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = type
  oscillator.frequency.value = frequency
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
  oscillator.connect(gain).connect(context.destination)
  oscillator.start(start)
  oscillator.stop(start + length + 0.02)
}

export function tick() {
  if (!context) return
  tone(1800, context.currentTime, 0.05, 0.25, 'square')
}

export function ding() {
  if (!context) return
  const now = context.currentTime
  tone(1318.5, now, 0.9, 0.35, 'sine')
  tone(2637, now, 0.5, 0.08, 'sine')
}
