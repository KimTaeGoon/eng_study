// 공개 단어 목록(TSL, NAWL) + 생성된 뜻·예문(scripts/gen/*.tsv)을 합쳐 src/data/words.json 생성
// 사용: node scripts/build-words.mjs
//
// gen/*.tsv 형식 (탭 구분, 헤더 없음):  word  pos  meaning  example  exampleKo

import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const OUT = join(root, '../src/data/words.json')
const META = join(root, '../src/data/words-meta.json') // 앱 시작 시 큰 JSON을 읽지 않고 버전만 확인

function readList(file, rankCol) {
  const lines = readFileSync(join(root, 'source', file), 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/)
  const head = lines[0].split(',')
  const r = head.indexOf(rankCol)
  return new Map(lines.slice(1).map((l) => l.split(',')).map((c) => [c[0].trim().toLowerCase(), Number(c[r])]))
}

const lists = {
  toeic: readList('tsl.csv', 'TSL Rank'),
  toefl: readList('nawl.csv', 'Rank'),
}

const gen = new Map()
for (const f of readdirSync(join(root, 'gen')).filter((f) => f.endsWith('.tsv')).sort()) {
  readFileSync(join(root, 'gen', f), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .forEach((line, i) => {
      const [word, pos, meaning, example, exampleKo] = line.split('\t').map((s) => s?.trim())
      if (!word || !meaning || !example || !exampleKo) throw new Error(`${f}:${i + 1} 필드 누락: ${line}`)
      gen.set(word.toLowerCase(), { word, pos, meaning, example, exampleKo })
    })
}

const words = []
const missing = { toeic: [], toefl: [] }
const allKeys = new Set([...lists.toeic.keys(), ...lists.toefl.keys()])
for (const key of allKeys) {
  const tags = Object.keys(lists).filter((t) => lists[t].has(key))
  const g = gen.get(key)
  if (!g) {
    tags.forEach((t) => missing[t].push(key))
    continue
  }
  // 정렬용 순위: TOEIC/TOEFL 목록 내 순위 중 작은 값
  const rank = Math.min(...tags.map((t) => lists[t].get(key)))
  words.push({ ...g, tags, rank })
}
words.sort((a, b) => a.rank - b.rank || a.word.localeCompare(b.word))

// 내용이 바뀌면 version을 올려야 앱이 기존 사용자 기기에 다시 동기화함
const prev = JSON.parse(readFileSync(OUT, 'utf8'))
const changed = JSON.stringify(prev.words) !== JSON.stringify(words)
const version = changed ? prev.version + 1 : prev.version
writeFileSync(META, JSON.stringify({ version, count: words.length }) + '\n')
writeFileSync(
  OUT,
  JSON.stringify(
    {
      version,
      note: 'Word lists: TOEIC Service List 1.2 & New Academic Word List 1.2 (Browne, Culligan & Phillips), CC BY-SA 4.0, newgeneralservicelist.com. 한국어 뜻·예문은 AI 생성. 이 파일도 CC BY-SA 4.0.',
      words,
    },
    null,
    0,
  ).replace(/\},\{/g, '},\n{') + '\n',
)

console.log(`words: ${words.length} (TOEIC ${words.filter((w) => w.tags.includes('toeic')).length}, TOEFL ${words.filter((w) => w.tags.includes('toefl')).length})`)
console.log(`missing: TOEIC ${missing.toeic.length}, TOEFL ${missing.toefl.length}`)
if (process.argv.includes('--missing')) console.log(missing.toeic.join(' '), '\n---\n', missing.toefl.join(' '))
