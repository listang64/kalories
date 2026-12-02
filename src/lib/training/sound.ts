interface Tone {
  frequency: number
  length: number
  volume: number
  square?: boolean
}

const RATE = 22050
const sounds: Record<'tick' | 'ding', HTMLAudioElement | null> = { tick: null, ding: null }

function render(partials: Tone[]): string {
  const total = Math.ceil(Math.max(...partials.map((p) => p.length)) * RATE) + 200
  const samples = new Float32Array(total)
  for (const { frequency, length, volume, square } of partials) {
    const count = Math.ceil(length * RATE)
    for (let i = 0; i < count; i += 1) {
      const t = i / RATE
      const envelope = Math.min(1, t / 0.006) * Math.exp((-5 * t) / length)
      const wave = Math.sin(2 * Math.PI * frequency * t)
      samples[i] = (samples[i] ?? 0) + (square ? Math.sign(wave) * 0.6 : wave) * volume * envelope
    }
  }
  const buffer = new DataView(new ArrayBuffer(44 + total * 2))
  const text = (offset: number, value: string) => [...value].forEach((char, i) => buffer.setUint8(offset + i, char.charCodeAt(0)))
  text(0, 'RIFF')
  buffer.setUint32(4, 36 + total * 2, true)
  text(8, 'WAVEfmt ')
  buffer.setUint32(16, 16, true)
  buffer.setUint16(20, 1, true)
  buffer.setUint16(22, 1, true)
  buffer.setUint32(24, RATE, true)
  buffer.setUint32(28, RATE * 2, true)
  buffer.setUint16(32, 2, true)
  buffer.setUint16(34, 16, true)
  text(36, 'data')
  buffer.setUint32(40, total * 2, true)
  samples.forEach((value, i) => buffer.setInt16(44 + i * 2, Math.max(-1, Math.min(1, value)) * 32767, true))
  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }))
}

function load(): Record<'tick' | 'ding', HTMLAudioElement> {
  const tickSound = (sounds.tick ??= new Audio(render([{ frequency: 1800, length: 0.06, volume: 0.45, square: true }])))
  const dingSound = (sounds.ding ??= new Audio(render([
    { frequency: 1318.5, length: 0.9, volume: 0.55 },
    { frequency: 2637, length: 0.5, volume: 0.12 },
  ])))
  return { tick: tickSound, ding: dingSound }
}

export function unlockSound() {
  const session = (navigator as { audioSession?: { type: string } }).audioSession
  if (session) session.type = 'playback'
  for (const audio of Object.values(load())) {
    audio.muted = true
    void audio
      .play()
      .then(() => {
        audio.pause()
        audio.currentTime = 0
        audio.muted = false
      })
      .catch(() => {
        audio.muted = false
      })
  }
}

function play(name: 'tick' | 'ding') {
  const audio = sounds[name]
  if (!audio) return
  audio.muted = false
  audio.currentTime = 0
  void audio.play().catch(() => undefined)
}

export const tick = () => play('tick')

export const ding = () => play('ding')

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
