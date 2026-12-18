import { useEffect, useState } from 'react'
import BackHeader from '../components/BackHeader'
import { Chip, Row } from '../components/Chip'
import { db, type ExamTag } from '../lib/db'
import { buildDictation, compareDictation, logPractice, type DictationItem } from '../lib/practice'
import { ACCENTS, hasAccent, speak, stopSpeaking, ttsSupported, type Accent } from '../lib/tts'

interface ListenSettings {
  count: number
  rate: number
  accent: Accent
  tags: ExamTag[]
}
const DEFAULTS: ListenSettings = { count: 5, rate: 0.9, accent: 'en-US', tags: [] }
const RATES = [0.7, 0.9, 1, 1.2]

type Result = ReturnType<typeof compareDictation>

export default function Dictation() {
  const [s, setS] = useState<ListenSettings | null>(null)
  const [items, setItems] = useState<DictationItem[] | null>(null)
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [scores, setScores] = useState<number[]>([])
  const [plays, setPlays] = useState(0)

  useEffect(() => {
    db.meta.get('listenSettings').then((m) => setS({ ...DEFAULTS, ...(m?.value as Partial<ListenSettings>) }))
    return stopSpeaking
  }, [])

  function update(next: ListenSettings) {
    setS(next)
    db.meta.put({ key: 'listenSettings', value: next })
  }

  async function start() {
    if (!s) return
    setItems(await buildDictation(s.count, s.tags))
    setIndex(0)
    setScores([])
    reset()
  }

  function reset() {
    setAnswer('')
    setResult(null)
    setPlays(0)
  }

  const item = items?.[index]

  function play(rate = s!.rate) {
    if (!item) return
    speak(item.sentence, { rate, accent: s!.accent })
    setPlays((n) => n + 1)
  }

  function check() {
    if (!item) return
    const r = compareDictation(item.sentence, answer)
    setResult(r)
    setScores((x) => [...x, r.score])
  }

  function next() {
    stopSpeaking()
    if (index + 1 >= (items?.length ?? 0)) logPractice()
    setIndex((i) => i + 1)
    reset()
  }

  if (!ttsSupported) {
    return (
      <div className="space-y-4">
        <BackHeader to="/practice" title="받아쓰기" />
        <p className="card">이 브라우저는 음성 읽기(TTS)를 지원하지 않습니다. Chrome이나 Safari 최신 버전을 사용해 주세요.</p>
      </div>
    )
  }
  if (!s) return null

  // 설정 화면
  if (!items) {
    return (
      <div className="space-y-4">
        <BackHeader to="/practice" title="받아쓰기" />
        <p className="text-sm text-slate-500">단어장의 예문을 듣고 그대로 받아 적습니다. 대소문자와 문장부호는 채점하지 않습니다.</p>
        <section className="card space-y-4">
          <Row label="문장 수">
            {[5, 10, 20].map((n) => (
              <Chip key={n} on={s.count === n} onClick={() => update({ ...s, count: n })}>
                {n}
              </Chip>
            ))}
          </Row>
          <Row label="속도">
            {RATES.map((r) => (
              <Chip key={r} on={s.rate === r} onClick={() => update({ ...s, rate: r })}>
                {r}x
              </Chip>
            ))}
          </Row>
          <Row label="억양">
            {ACCENTS.map((a) => (
              <Chip key={a.value} on={s.accent === a.value} onClick={() => update({ ...s, accent: a.value })}>
                {a.label}
              </Chip>
            ))}
          </Row>
          {!hasAccent(s.accent) && <p className="text-xs text-amber-600">이 기기에 해당 억양 음성이 없어 다른 영어 음성으로 읽습니다.</p>}
          <Row label="범위">
            {(['toeic', 'toefl'] as const).map((t) => {
              const on = s.tags.includes(t)
              return (
                <Chip key={t} on={on} onClick={() => update({ ...s, tags: on ? s.tags.filter((x) => x !== t) : [...s.tags, t] })}>
                  {t.toUpperCase()}
                </Chip>
              )
            })}
          </Row>
        </section>
        <button type="button" className="btn-primary w-full" onClick={start}>
          시작
        </button>
      </div>
    )
  }

  // 결과 화면
  if (!item) {
    const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0
    return (
      <div className="space-y-4">
        <BackHeader to="/practice" title="받아쓰기" />
        <div className="card space-y-3 text-center">
          <div className="text-sm text-slate-500">평균 정확도</div>
          <div className="text-5xl font-bold">{Math.round(avg * 100)}%</div>
          <div className="text-sm text-slate-500">{scores.length}문장</div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-ghost" onClick={() => setItems(null)}>
            설정
          </button>
          <button type="button" className="btn-primary" onClick={start}>
            다시 하기
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <BackHeader to="/practice" title="받아쓰기" right={<span className="text-sm text-slate-500">{index + 1}/{items.length}</span>} />

      <div className="card flex items-center justify-center gap-3 py-6">
        <button type="button" className="btn-primary px-6 text-lg" onClick={() => play()}>
          ▶ {plays === 0 ? '듣기' : '다시 듣기'}
        </button>
        <button type="button" className="btn-ghost" onClick={() => play(0.6)} aria-label="느리게 듣기">
          🐢
        </button>
      </div>

      <textarea
        className="input text-lg"
        rows={3}
        placeholder="들은 문장을 입력하세요"
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        disabled={!!result}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
      />

      {!result ? (
        <button type="button" className="btn-primary w-full" disabled={!answer.trim()} onClick={check}>
          확인
        </button>
      ) : (
        <div className="space-y-3">
          <div className="card space-y-2">
            <div className="flex justify-between text-sm">
              <span className="font-semibold">정답</span>
              <span className={result.score === 1 ? 'text-emerald-600' : 'text-slate-500'}>{Math.round(result.score * 100)}%</span>
            </div>
            <p className="text-lg leading-relaxed">
              {result.tokens.map((t, i) => (
                <span
                  key={i}
                  className={t.status === 'missing' ? 'rounded bg-rose-100 px-0.5 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : ''}
                >
                  {t.text}{' '}
                </span>
              ))}
            </p>
            {result.extra.length > 0 && (
              <p className="text-sm text-slate-500">
                잘못 쓴 단어: <span className="text-rose-600 line-through">{result.extra.join(', ')}</span>
              </p>
            )}
            {item.translation && <p className="text-sm text-slate-500">{item.translation}</p>}
            <p className="text-xs text-slate-400">핵심 단어: {item.word}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-ghost" onClick={() => play()}>
              ▶ 다시 듣기
            </button>
            <button type="button" className="btn-primary" onClick={next}>
              {index + 1 < items.length ? '다음' : '결과 보기'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
