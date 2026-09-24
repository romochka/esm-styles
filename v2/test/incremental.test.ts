// Тесты пересборки без лишней работы: журнал чтений хоста и кэш разбора.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { recordingHost, sameAnswers, type SourceHost } from '../src/host.ts'
import { createParseCache } from '../src/parse-cache.ts'
import { loadProject } from '../src/pipeline.ts'
import { lintProject } from '../src/lint-core.ts'

/** Хост в памяти: файлы — словарь, его можно править между сборками. */
const memoryHost = (files: Record<string, string>): SourceHost => ({
  readFile: (abs) => files[abs],
  fileExists: (abs) => abs in files,
  listFiles: (dir, extensions) =>
    Object.keys(files)
      .filter((abs) => abs.startsWith(dir + path.sep))
      .filter((abs) => extensions.some((ext) => abs.endsWith(ext)))
      .map((abs) => path.relative(dir, abs))
      .sort(),
})

const root = '/app'
const at = (rel: string) => path.join(root, rel)

const fixture = (): Record<string, string> => ({
  [at('card.tsx')]:
    `export const Card = () => (\n` +
    `  <article className="Card"><Title /><p>текст</p></article>\n` +
    `)\n`,
  [at('title.tsx')]: `export const Title = () => <header><h1>t</h1></header>\n`,
  [at('styles/card.styles.ts')]:
    `export const Card = {\n` +
    `  header: { h1: { fontSize: '2rem' } },\n` +
    `  aside: { width: '25%' },\n` +
    `} satisfies StyleOf<Markup.Card>\n`,
})

test('журнал чтений: те же ответы — та же картина, любое отличие — нет', () => {
  const files = fixture()
  const host = memoryHost(files)
  const recording = recordingHost(host)
  loadProject(root, {}, recording.host)
  assert.ok(recording.log.length > 0)
  assert.equal(sameAnswers(host, recording.log), true)

  // правка текста
  files[at('title.tsx')] += '// правка\n'
  assert.equal(sameAnswers(host, recording.log), false)
  files[at('title.tsx')] = fixture()[at('title.tsx')]
  assert.equal(sameAnswers(host, recording.log), true)

  // новый файл меняет листинг, хотя ни один прочитанный текст не тронут
  files[at('extra.tsx')] = `export const Extra = () => <b />\n`
  assert.equal(sameAnswers(host, recording.log), false)
})

test('кэш разбора: неизменный файл не разбирается, изменённый — разбирается', () => {
  const files = fixture()
  const host = memoryHost(files)
  const cache = createParseCache()

  loadProject(root, {}, host, cache)
  const cardEntry = cache.markup.get(at('card.tsx'))
  const titleEntry = cache.markup.get(at('title.tsx'))
  assert.ok(cardEntry && titleEntry)

  files[at('title.tsx')] = `export const Title = () => <header><h2>t</h2></header>\n`
  loadProject(root, {}, host, cache)
  // запись того же объекта — разбора не было
  assert.equal(cache.markup.get(at('card.tsx')), cardEntry)
  // текст другой — запись новая
  assert.notEqual(cache.markup.get(at('title.tsx')), titleEntry)
})

test('кэш разбора: конвейер не портит разобранное между сборками', () => {
  const host = memoryHost(fixture())
  const cache = createParseCache()
  // Title прозрачен и вклеивается в Card: ровно тот случай, когда конвейер
  // сливает и дописывает узлы, — если он тронет сам кэш, вторая сборка
  // увидит разметку, приклеенную дважды
  const snapshot = () =>
    JSON.stringify(loadProject(root, {}, host, cache).styled.map((c) => c.root))
  const first = snapshot()
  assert.equal(snapshot(), first)
  assert.equal(snapshot(), first)
  // и совпадает со сборкой вообще без кэша
  assert.equal(
    JSON.stringify(loadProject(root, {}, host).styled.map((c) => c.root)),
    first
  )
})

test('кэш разбора: записи удалённых файлов выбрасываются', () => {
  const files = fixture()
  const host = memoryHost(files)
  const cache = createParseCache()
  loadProject(root, {}, host, cache)
  assert.ok(cache.markup.has(at('title.tsx')))
  delete files[at('title.tsx')]
  loadProject(root, {}, host, cache)
  assert.equal(cache.markup.has(at('title.tsx')), false)
})

test('кэш разбора в линтере: тот же вывод, дерево стиля переиспользуется', () => {
  const files = fixture()
  const host = memoryHost(files)
  const cache = createParseCache()
  const opts = { appRoot: root, stylesDir: at('styles'), cwd: root, host }

  const plain = lintProject(loadProject(root, {}, host), opts)
  const cached = lintProject(loadProject(root, {}, host, cache), { ...opts, parseCache: cache })
  assert.deepEqual(cached, plain)
  assert.ok(plain.some((w) => w.message.includes('"aside" is not in the markup')))

  const sf = cache.styles.get(at('styles/card.styles.ts'))?.sf
  assert.ok(sf)
  lintProject(loadProject(root, {}, host, cache), { ...opts, parseCache: cache })
  assert.equal(cache.styles.get(at('styles/card.styles.ts'))?.sf, sf)

  // стиль поправили — предупреждение ушло, дерево новое
  files[at('styles/card.styles.ts')] = files[at('styles/card.styles.ts')].replace(
    "  aside: { width: '25%' },\n",
    ''
  )
  const after = lintProject(loadProject(root, {}, host, cache), { ...opts, parseCache: cache })
  assert.ok(!after.some((w) => w.message.includes('aside')))
  assert.notEqual(cache.styles.get(at('styles/card.styles.ts'))?.sf, sf)
})
