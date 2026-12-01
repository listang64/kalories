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

const VOICE_KEY = 'kalories.trainingVoice'

export function voiceEnabled(): boolean {
  try {
    return localStorage.getItem(VOICE_KEY) !== 'off'
  } catch {
    return true
  }
}

export function setVoiceEnabled(on: boolean) {
  try {
    localStorage.setItem(VOICE_KEY, on ? 'on' : 'off')
  } catch {
    return
  }
  if (!on) window.speechSynthesis?.cancel()
}

function frenchVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices()
  return voices.find((voice) => voice.lang === 'fr-FR' && voice.localService) ?? voices.find((voice) => voice.lang.startsWith('fr'))
}

export function speak(text: string) {
  if (!('speechSynthesis' in window)) return
  const synth = window.speechSynthesis
  synth.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'fr-FR'
  utterance.rate = 1.02
  const voice = frenchVoice()
  if (voice) utterance.voice = voice
  synth.speak(utterance)
}

export function unlockVoice() {
  if (!('speechSynthesis' in window)) return
  const utterance = new SpeechSynthesisUtterance(' ')
  utterance.volume = 0
  window.speechSynthesis.speak(utterance)
}
