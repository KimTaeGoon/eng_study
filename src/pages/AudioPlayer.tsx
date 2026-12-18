import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import BackHeader from '../components/BackHeader'
import { Chip, Row } from '../components/Chip'

const RATES = [0.75, 0.9, 1, 1.25, 1.5]

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`

/** 기기의 음원 파일을 재생 (업로드·저장하지 않음). 속도 조절, 앞뒤 이동, A-B 구간 반복 */
export default function AudioPlayer() {
  const audio = useRef<HTMLAudioElement>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(1)
  const [a, setA] = useState<number | null>(null)
  const [b, setB] = useState<number | null>(null)

  useEffect(() => () => void (src && URL.revokeObjectURL(src)), [src])

  function open(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setSrc(URL.createObjectURL(file))
    setName(file.name)
    setA(null)
    setB(null)
    setTime(0)
  }

  function onTime() {
    const el = audio.current!
    // B 지점에 도달하면 A로 되돌아감
    if (a !== null && b !== null && el.currentTime >= b) el.currentTime = a
    setTime(el.currentTime)
  }

  function seek(delta: number) {
    const el = audio.current
    if (el) el.currentTime = Math.min(Math.max(0, el.currentTime + delta), duration || 0)
  }

  function toggle() {
    const el = audio.current
    if (!el) return
    if (el.paused) el.play()
    else el.pause()
  }

  function mark() {
    const t = audio.current?.currentTime ?? 0
    if (a === null) setA(t)
    else if (b === null) {
      if (t > a) setB(t)
      else {
        setA(t)
      }
    } else {
      setA(null)
      setB(null)
    }
  }

  return (
    <div className="space-y-4">
      <BackHeader to="/practice" title="내 음원 구간 반복" />
      <p className="text-sm text-slate-500">휴대폰에 있는 음원 파일을 열어 재생합니다. 파일은 업로드되거나 앱에 저장되지 않습니다.</p>

      <label className="btn-ghost w-full cursor-pointer">
        🎵 음원 파일 열기
        <input type="file" accept="audio/*" className="hidden" onChange={open} />
      </label>

      {src && (
        <>
          <audio
            ref={audio}
            src={src}
            onLoadedMetadata={(e) => {
              setDuration(e.currentTarget.duration)
              e.currentTarget.playbackRate = rate
            }}
            onTimeUpdate={onTime}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          />
          <div className="card space-y-4">
            <div className="truncate text-sm font-semibold">{name}</div>
            <div className="relative">
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={0.1}
                value={time}
                onChange={(e) => {
                  if (audio.current) audio.current.currentTime = Number(e.target.value)
                }}
                className="w-full accent-blue-600"
              />
              {duration > 0 && a !== null && (
                <div
                  className="pointer-events-none absolute top-0 h-2 rounded bg-amber-400/50"
                  style={{ left: `${(a / duration) * 100}%`, width: `${(((b ?? time) - a) / duration) * 100}%` }}
                />
              )}
            </div>
            <div className="flex justify-between text-xs text-slate-500 tabular-nums">
              <span>{fmt(time)}</span>
              <span>{fmt(duration)}</span>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button type="button" className="btn-ghost" onClick={() => seek(-5)}>
                ⏪ 5초
              </button>
              <button type="button" className="btn-primary px-8 text-xl" onClick={toggle}>
                {playing ? '⏸' : '▶'}
              </button>
              <button type="button" className="btn-ghost" onClick={() => seek(5)}>
                5초 ⏩
              </button>
            </div>
            <button type="button" className={`btn w-full ${a !== null && b !== null ? 'bg-amber-500 text-white' : 'btn-ghost'}`} onClick={mark}>
              {a === null ? 'A 지점 표시' : b === null ? `B 지점 표시 (A ${fmt(a)})` : `구간 반복 중 ${fmt(a)}–${fmt(b)} · 해제`}
            </button>
          </div>
          <div className="card">
            <Row label="재생 속도">
              {RATES.map((r) => (
                <Chip
                  key={r}
                  on={rate === r}
                  onClick={() => {
                    setRate(r)
                    if (audio.current) audio.current.playbackRate = r
                  }}
                >
                  {r}x
                </Chip>
              ))}
            </Row>
          </div>
        </>
      )}
    </div>
  )
}
