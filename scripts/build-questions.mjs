// scripts/questions/*.tsv → src/data/questions.json, questions-meta.json
// 사용: node scripts/build-questions.mjs
//
// TSV 형식 (탭 구분, 헤더 없음, # 으로 시작하면 주석):
//   id  exam(toeic|toefl)  kind(part5|vocab)  category  prompt  A|B|C|D  answer(A-D)  explanation
// id는 한 번 정하면 바꾸지 않음 (학습 기록·오답노트가 id로 연결됨)

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const OUT = join(root, '../src/data/questions.json')
const META = join(root, '../src/data/questions-meta.json')
const dir = join(root, 'questions')

function seededShuffle(arr, seed) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)
    const j = (h >>> 0) % (i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const questions = []
const ids = new Set()
for (const f of readdirSync(dir).filter((f) => f.endsWith('.tsv')).sort()) {
  readFileSync(join(dir, f), 'utf8')
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (!line.trim() || line.startsWith('#')) return
      const where = `${f}:${i + 1}`
      const [id, exam, kind, category, prompt, choicesRaw, answer, explanation] = line.split('\t').map((s) => s?.trim())
      const choices = choicesRaw?.split('|').map((s) => s.trim())
      const a = 'ABCD'.indexOf(answer)
      if (!id || !prompt || !explanation) throw new Error(`${where} 필드 누락`)
      if (ids.has(id)) throw new Error(`${where} 중복 id: ${id}`)
      if (!['toeic', 'toefl'].includes(exam) || !['part5', 'vocab'].includes(kind)) throw new Error(`${where} exam/kind 오류`)
      if (choices?.length !== 4 || new Set(choices).size !== 4) throw new Error(`${where} 보기는 서로 다른 4개여야 함`)
      if (a < 0) throw new Error(`${where} 정답은 A-D`)
      if (kind === 'part5' && !prompt.includes('_____')) throw new Error(`${where} Part 5 문제에 빈칸(_____) 없음`)
      ids.add(id)
      // 작성 시 정답 위치가 한쪽으로 몰리지 않도록 id 기반으로 보기 순서를 섞음 (항상 같은 결과)
      const order = seededShuffle([0, 1, 2, 3], id)
      questions.push({
        id,
        exam,
        kind,
        category,
        prompt,
        choices: order.map((i) => choices[i]),
        answer: order.indexOf(a),
        explanation,
      })
    })
}

const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { version: 0, questions: [] }
const changed = JSON.stringify(prev.questions) !== JSON.stringify(questions)
const version = changed ? prev.version + 1 : prev.version
writeFileSync(META, JSON.stringify({ version, count: questions.length }) + '\n')
writeFileSync(
  OUT,
  JSON.stringify({ version, note: 'AI가 작성한 연습 문제 (기출 아님). CC BY-SA 4.0.', questions }, null, 0).replace(
    /\},\{/g,
    '},\n{',
  ) + '\n',
)

const count = (k) => questions.filter((q) => `${q.exam}/${q.kind}` === k).length
console.log(`questions: ${questions.length} (toeic/part5 ${count('toeic/part5')}, toefl/vocab ${count('toefl/vocab')})`)
