/** 억양 선택. TOEIC 듣기는 미국·영국·호주·캐나다 발음이 섞여 나오므로 'mix' 제공 */
export type Accent = 'en-US' | 'en-GB' | 'en-AU' | 'en-CA' | 'mix'

export const ACCENTS: { value: Accent; label: string }[] = [
  { value: 'en-US', label: '미국' },
  { value: 'en-GB', label: '영국' },
  { value: 'en-AU', label: '호주' },
  { value: 'en-CA', label: '캐나다' },
  { value: 'mix', label: '섞어서' },
]

export const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window

let voices: SpeechSynthesisVoice[] = []
function loadVoices() {
  voices = speechSynthesis.getVoices()
}
if (ttsSupported) {
  loadVoices()
  speechSynthesis.addEventListener('voiceschanged', loadVoices)
}

/** 이 기기에서 해당 억양 음성을 쓸 수 있는지 */
export function hasAccent(accent: Accent) {
  return accent === 'mix' || voices.some((v) => v.lang.replace('_', '-') === accent)
}

function pickVoice(accent: Accent) {
  const pool = accent === 'mix' ? voices.filter((v) => v.lang.startsWith('en')) : voices.filter((v) => v.lang.replace('_', '-') === accent)
  if (pool.length === 0) return voices.find((v) => v.lang.startsWith('en'))
  return accent === 'mix' ? pool[Math.floor(Math.random() * pool.length)] : (pool.find((v) => v.localService) ?? pool[0])
}

export interface SpeakOptions {
  rate?: number
  accent?: Accent
  onEnd?: () => void
}

/** 영어 문장 읽기. 반환값은 실제로 사용한 음성 언어 (예: en-GB) */
export function speak(text: string, { rate = 0.9, accent = 'en-US', onEnd }: SpeakOptions = {}): string | undefined {
  if (!ttsSupported) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  const voice = pickVoice(accent)
  u.lang = voice?.lang ?? 'en-US'
  if (voice) u.voice = voice
  u.rate = rate
  if (onEnd) u.onend = onEnd
  speechSynthesis.speak(u)
  return u.lang
}

export function stopSpeaking() {
  if (ttsSupported) speechSynthesis.cancel()
}
