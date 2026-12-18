import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import BackHeader from '../components/BackHeader'
import { Chip, Row } from '../components/Chip'
import { db, type Recording } from '../lib/db'
import { beep, countWords, getRecognition, logPractice, PROMPTS, randomPrompt, recorderMimeType, type PracticePrompt } from '../lib/practice'
import { speak } from '../lib/tts'

interface SpeakSettings {
  prep: number
  response: number
  transcript: boolean
}
const DEFAULTS: SpeakSettings = { prep: 15, response: 45, transcript: false }
const PRESETS = [
  { prep: 15, response: 45 },
  { prep: 20, response: 60 },
  { prep: 30, response: 60 },
  { prep: 0, response: 45 },
]
type Phase = 'setup' | 'prep' | 'speak' | 'done'

export default function Speaking() {
  const [s, setS] = useState<SpeakSettings | null>(null)
  const [prompt, setPrompt] = useState<PracticePrompt>(() => randomPrompt('speaking'))
  const [type, setType] = useState('')
  const [phase, setPhase] = useState<Phase>('setup')
  const [left, setLeft] = useState(0)
  const [error, setError] = useState('')
  const [transcript, setTranscript] = useState('')
  const [interim, setInterim] = useState('')
  const [last, setLast] = useState<Recording | null>(null)

  const stream = useRef<MediaStream | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const recognition = useRef<{ stop(): void } | null>(null)
  const chunks = useRef<Blob[]>([])
  const speakStart = useRef(0)
  const finalText = useRef('')

  const history = useLiveQuery(() => db.recordings.orderBy('createdAt').reverse().limit(20).toArray())
  const Recognition = getRecognition()
  const mime = recorderMimeType()

  useEffect(() => {
    db.meta.get('speakSettings').then((m) => setS({ ...DEFAULTS, ...(m?.value as Partial<SpeakSettings>) }))
    return () => cleanup()
  }, [])

  // 단계별 카운트다운. 0이 되면 다음 단계로
  useEffect(() => {
    if (phase !== 'prep' && phase !== 'speak') return
    const total = phase === 'prep' ? s!.prep : s!.response
    const deadline = Date.now() + total * 1000
    const t = setInterval(() => {
      const sec = Math.ceil((deadline - Date.now()) / 1000)
      setLeft(sec)
      if (sec <= 0) {
        clearInterval(t)
        if (phase === 'prep') startSpeaking()
        else stopSpeaking()
      }
    }, 200)
    return () => clearInterval(t)
    // 단계가 바뀔 때만 타이머를 다시 시작
  }, [phase]) // eslint-disable-line react-hooks/exhaustive-deps

  function update(next: SpeakSettings) {
    setS(next)
    db.meta.put({ key: 'speakSettings', value: next })
  }

  function cleanup() {
    recognition.current?.stop()
    if (recorder.current?.state === 'recording') recorder.current.stop()
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
  }

  async function begin() {
    setError('')
    if (!mime || !navigator.mediaDevices?.getUserMedia) {
      setError('이 브라우저는 녹음을 지원하지 않습니다.')
      return
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      setError('마이크 권한이 필요합니다. 브라우저 설정에서 마이크를 허용해 주세요.')
      return
    }
    setTranscript('')
    setInterim('')
    setLast(null)
    if (s!.prep > 0) {
      setLeft(s!.prep)
      setPhase('prep')
    }
    else startSpeaking()
  }

  function startSpeaking() {
    beep(880)
    chunks.current = []
    finalText.current = ''
    const rec = new MediaRecorder(stream.current!, { mimeType: mime })
    rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data)
    rec.onstop = save
    rec.start()
    recorder.current = rec
    speakStart.current = Date.now()

    if (s!.transcript && Recognition) {
      const r = new Recognition()
      r.lang = 'en-US'
      r.continuous = true
      r.interimResults = true
      r.onresult = (e) => {
        let temp = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i]
          if (res.isFinal) finalText.current += res[0].transcript + ' '
          else temp += res[0].transcript
        }
        setTranscript(finalText.current)
        setInterim(temp)
      }
      r.onerror = () => {}
      r.start()
      recognition.current = r
    }
    setLeft(s!.response)
    setPhase('speak')
  }

  function stopSpeaking() {
    beep(440, 300)
    recognition.current?.stop()
    recognition.current = null
    if (recorder.current?.state === 'recording') recorder.current.stop()
    setPhase('done')
  }

  async function save() {
    const blob = new Blob(chunks.current, { type: mime })
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    const rec: Recording = {
      promptId: prompt.id,
      prompt: prompt.text,
      blob,
      mimeType: mime!,
      durationSec: Math.round((Date.now() - speakStart.current) / 1000),
      transcript: finalText.current.trim() || undefined,
      createdAt: Date.now(),
    }
    rec.id = await db.recordings.add(rec)
    setLast(rec)
    logPractice()
  }

  function nextPrompt() {
    const pool = PROMPTS.filter((p) => p.kind === 'speaking' && p.id !== prompt.id && (!type || p.type === type))
    setPrompt(pool[Math.floor(Math.random() * pool.length)] ?? randomPrompt('speaking', prompt.id))
    setPhase('setup')
    setLast(null)
  }

  if (!s) return null
  const types = [...new Set(PROMPTS.filter((p) => p.kind === 'speaking').map((p) => p.type))]
  const busy = phase === 'prep' || phase === 'speak'

  return (
    <div className="space-y-4">
      <BackHeader to="/practice" title="말하기" />

      {!busy && (
        <div className="flex flex-wrap gap-2">
          <Chip on={!type} onClick={() => setType('')}>
            전체
          </Chip>
          {types.map((t) => (
            <Chip key={t} on={type === t} onClick={() => setType(t)}>
              {t}
            </Chip>
          ))}
        </div>
      )}

      <div className="card space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>{prompt.type}</span>
          {!busy && (
            <button type="button" onClick={nextPrompt}>
              🔄 다른 주제
            </button>
          )}
        </div>
        <p className="text-lg leading-relaxed">{prompt.text}</p>
        <button type="button" className="text-sm text-slate-500" onClick={() => speak(prompt.text, { rate: 0.95 })}>
          🔊 주제 듣기
        </button>
      </div>

      {busy && (
        <div className={`card py-8 text-center ${phase === 'speak' ? 'ring-2 ring-rose-500' : ''}`}>
          <div className="text-sm text-slate-500">{phase === 'prep' ? '준비 시간' : '🔴 녹음 중 — 답변하세요'}</div>
          <div className="text-6xl font-bold tabular-nums">{Math.max(0, left)}</div>
          {phase === 'speak' && s.transcript && (
            <p className="mt-4 text-left text-sm">
              {transcript}
              <span className="text-slate-400">{interim}</span>
            </p>
          )}
          <button type="button" className="btn-ghost mt-4" onClick={phase === 'prep' ? startSpeaking : stopSpeaking}>
            {phase === 'prep' ? '바로 답변 시작' : '답변 끝내기'}
          </button>
        </div>
      )}

      {phase === 'setup' && (
        <>
          <section className="card space-y-3">
            <Row label="준비 / 답변 시간 (초)">
              {PRESETS.map((p) => (
                <Chip key={`${p.prep}-${p.response}`} on={s.prep === p.prep && s.response === p.response} onClick={() => update({ ...s, ...p })}>
                  {p.prep} / {p.response}
                </Chip>
              ))}
            </Row>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-slate-500">직접 설정</span>
              <input type="number" min={0} max={300} className="input w-20 py-1.5" value={s.prep} onChange={(e) => update({ ...s, prep: Math.max(0, Number(e.target.value) || 0) })} />
              <span>/</span>
              <input
                type="number"
                min={5}
                max={600}
                className="input w-20 py-1.5"
                value={s.response}
                onChange={(e) => update({ ...s, response: Math.max(5, Number(e.target.value) || 5) })}
              />
            </div>
            <p className="text-xs text-slate-500">시험 버전에 따라 과제별 시간이 다르니, 응시할 시험의 공식 안내에 맞춰 조정하세요.</p>
            {Recognition ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={s.transcript} onChange={(e) => update({ ...s, transcript: e.target.checked })} className="size-4" />
                자막 표시 (음성 인식 — 일부 기기에서는 녹음과 동시에 동작하지 않을 수 있음)
              </label>
            ) : (
              <p className="text-xs text-slate-400">이 브라우저는 음성 인식을 지원하지 않아 자막을 표시할 수 없습니다.</p>
            )}
          </section>
          {error && <p className="card text-sm text-rose-600">{error}</p>}
          <button type="button" className="btn-primary w-full" onClick={begin}>
            🎙️ 시작
          </button>
        </>
      )}

      {phase === 'done' && last && (
        <div className="space-y-3">
          <RecordingCard rec={last} />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-ghost" onClick={() => setPhase('setup')}>
              같은 주제 다시
            </button>
            <button type="button" className="btn-primary" onClick={nextPrompt}>
              다음 주제
            </button>
          </div>
        </div>
      )}

      {phase === 'setup' && history && history.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-500">최근 녹음</h2>
          {history.map((r) => (
            <RecordingCard key={r.id} rec={r} compact />
          ))}
        </section>
      )}
    </div>
  )
}

function RecordingCard({ rec, compact }: { rec: Recording; compact?: boolean }) {
  const url = useMemo(() => URL.createObjectURL(rec.blob), [rec.blob])
  useEffect(() => () => URL.revokeObjectURL(url), [url])

  const words = rec.transcript ? countWords(rec.transcript) : 0
  return (
    <div className="card space-y-2 text-sm">
      <div className="flex justify-between text-xs text-slate-500">
        <span>{new Date(rec.createdAt).toLocaleString()}</span>
        <span>{rec.durationSec}초</span>
      </div>
      {compact && <p className="line-clamp-2">{rec.prompt}</p>}
      {url && <audio controls src={url} className="w-full" />}
      {rec.transcript && (
        <>
          <p className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/50">{rec.transcript}</p>
          <p className="text-xs text-slate-500">
            {words}단어 · 분당 약 {rec.durationSec ? Math.round((words / rec.durationSec) * 60) : 0}단어
          </p>
        </>
      )}
      {compact && (
        <button type="button" className="text-xs text-slate-400" onClick={() => confirm('녹음을 삭제할까요?') && rec.id && db.recordings.delete(rec.id)}>
          삭제
        </button>
      )}
    </div>
  )
}
