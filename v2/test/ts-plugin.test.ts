// Тест плагина языковой службы — насквозь, через настоящий tsserver.
//
// Проверять его иначе нельзя: половина работы плагина — это то, как его
// грузит чужой процесс (CommonJS, require, форма module.exports) и откуда
// он берёт текст. Поэтому поднимаем tsserver на временном проекте
// и спрашиваем диагностику ровно так, как её спрашивает редактор.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const v2Root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.resolve(v2Root, '..')
const tsserver = path.join(repoRoot, 'node_modules/typescript/lib/tsserver.js')

type Diagnostic = { text: string; category: string; source?: string }

/** Типы токенов TypeScript по порядку его перечисления (формат 2020). */
const TOKEN_TYPES = [
  'class',
  'enum',
  'interface',
  'namespace',
  'typeParameter',
  'type',
  'parameter',
  'variable',
  'enumMember',
  'property',
  'function',
  'member',
]

/** Проект-фикстура: разметка, стили с заведомым жёлтым и tsconfig с плагином. */
/** split — как в боевом проекте: разметка и стили в разных tsconfig,
 *  и плагин прописан в обоих. */
const makeFixture = ({ split = false }: { split?: boolean } = {}): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'esm-styles-plugin-'))
  const write = (rel: string, text: string) => {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, text)
  }

  // плагин ищется как обычный пакет — кладём ссылку в node_modules
  fs.mkdirSync(path.join(dir, 'node_modules'), { recursive: true })
  fs.symlinkSync(v2Root, path.join(dir, 'node_modules/esm-styles'))
  fs.symlinkSync(
    path.join(repoRoot, 'node_modules/typescript'),
    path.join(dir, 'node_modules/typescript')
  )

  write(
    'tsconfig.json',
    JSON.stringify({
      compilerOptions: {
        target: 'ES2020',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        jsx: 'react-jsx',
        strict: true,
        noEmit: true,
        plugins: [{ name: 'esm-styles/plugin', stylesPath: './styles' }],
      },
      include: ['**/*'],
      ...(split ? { exclude: ['styles', 'node_modules'] } : {}),
    })
  )
  if (split) {
    write(
      'styles/tsconfig.json',
      JSON.stringify({
        compilerOptions: {
          target: 'ES2020',
          module: 'ESNext',
          moduleResolution: 'Bundler',
          strict: true,
          noEmit: true,
          plugins: [
            { name: 'esm-styles/plugin', basePath: '..', stylesPath: './styles' },
          ],
        },
        include: ['**/*'],
      })
    )
  }

  write(
    'card.tsx',
    `export const Card = () => (\n` +
      `  <article className="Card">\n` +
      `    <header><h1>заголовок</h1></header>\n` +
      `  </article>\n` +
      `)\n`
  )

  // aside в разметке нет — это и есть жёлтое, которого мы ждём
  write(
    'styles/card.styles.ts',
    `export const Card = {\n` +
      `  display: 'flex',\n` +
      `  header: { h1: { fontSize: '2rem' } },\n` +
      `  aside: { width: '25%' },\n` +
      `} satisfies StyleOf<Markup.Card>\n`
  )

  // окружения у фикстуры нет: типы здесь не проверяем, проверяем жёлтое
  write(
    'styles/esm-styles-env.ts',
    `declare global {\n` +
      `  type StyleOf<T> = Record<string, unknown>\n` +
      `  namespace Markup {\n    type Card = 'Card'\n  }\n}\n` +
      `export {}\n`
  )

  return dir
}

/** Минимальный клиент tsserver: шлём команды, ждём события. */
const openSession = (projectDir: string) => {
  // --allowLocalPluginLoads: без него tsserver ищет плагин только рядом
  // с собой и не заглядывает в node_modules проекта. VSCode этот флаг
  // выставляет для доверенных папок — здесь эмулируем то же.
  const child: ChildProcess = spawn(
    process.execPath,
    [tsserver, '--allowLocalPluginLoads'],
    { cwd: projectDir, stdio: ['pipe', 'pipe', 'pipe'] }
  )

  type Waiter = { event: string; resolve: (body: unknown) => void }
  const waiters: Waiter[] = []
  const answers = new Map<number, (body: unknown) => void>()
  let buffer = ''
  child.stdout!.on('data', (chunk: Buffer) => {
    buffer += chunk.toString('utf8')
    // протокол: заголовки, пустая строка, ровно одна строка JSON
    let nl: number
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim()
      buffer = buffer.slice(nl + 1)
      if (!line.startsWith('{')) continue
      const message = JSON.parse(line) as {
        type: string
        event?: string
        request_seq?: number
        body?: unknown
      }
      if (message.type === 'response') {
        const answer = answers.get(message.request_seq ?? -1)
        if (answer) {
          answers.delete(message.request_seq!)
          answer(message.body)
        }
        continue
      }
      if (message.type !== 'event') continue
      const index = waiters.findIndex((w) => w.event === message.event)
      if (index >= 0) waiters.splice(index, 1)[0].resolve(message.body)
    }
  })

  let seq = 0
  const send = (command: string, args: unknown): number => {
    const current = ++seq
    child.stdin!.write(
      `${JSON.stringify({ seq: current, type: 'request', command, arguments: args })}\n`
    )
    return current
  }

  /** Ответ на конкретный запрос (у команд без событий только он и есть). */
  const ask = (command: string, args: unknown): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`tsserver не ответил на «${command}» за 60 с`)),
        60_000
      )
      answers.set(send(command, args), (body) => {
        clearTimeout(timer)
        resolve(body)
      })
    })

  const waitFor = (event: string): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`tsserver не прислал «${event}» за 60 с`)),
        60_000
      )
      waiters.push({
        event,
        resolve: (body) => {
          clearTimeout(timer)
          resolve(body)
        },
      })
    })

  /** Наши диагностики для файла (чужие — не наша забота). */
  const ourDiagnostics = async (file: string): Promise<Diagnostic[]> => {
    const wanted = waitFor('semanticDiag')
    send('geterr', { files: [path.join(projectDir, file)], delay: 0 })
    const body = (await wanted) as { diagnostics: Diagnostic[] }
    return body.diagnostics.filter((d) => d.source === 'esm-styles')
  }

  /** Семантические токены файла: текст ключа → тип токена. */
  const classifications = async (
    file: string,
    text: string
  ): Promise<Map<string, string>> => {
    const body = (await ask('encodedSemanticClassifications-full', {
      file: path.join(projectDir, file),
      start: 0,
      length: text.length,
      format: '2020',
    })) as { spans?: number[] }
    const spans = body?.spans ?? []
    const map = new Map<string, string>()
    for (let i = 0; i + 3 <= spans.length; i += 3) {
      map.set(
        text.slice(spans[i], spans[i] + spans[i + 1]),
        TOKEN_TYPES[(spans[i + 2] >> 8) - 1]
      )
    }
    return map
  }

  return { send, ourDiagnostics, classifications, close: () => child.kill() }
}

test('плагин отдаёт жёлтое линтера как диагностику редактора', async () => {
  if (!fs.existsSync(path.join(v2Root, 'plugin/index.js'))) {
    throw new Error('сначала «npm run plugin:v2» — плагин не собран')
  }
  const dir = makeFixture()
  const session = openSession(dir)
  const file = 'styles/card.styles.ts'
  try {
    session.send('open', { file: path.join(dir, file) })

    const first = await session.ourDiagnostics(file)
    assert.ok(
      first.some((d) => d.text.includes('"aside" is not in the markup')),
      `ожидали жёлтое про aside, получили: ${JSON.stringify(first)}`
    )
    assert.equal(first[0].category, 'warning')

    // Правка в буфере, без записи на диск: жёлтое обязано её увидеть —
    // ради этого плагин и читает снапшоты, а не файлы.
    session.send('change', {
      file: path.join(dir, file),
      line: 5,
      offset: 1,
      endLine: 5,
      endOffset: 1,
      insertString: "  footer: { color: 'red' },\n",
    })
    const second = await session.ourDiagnostics(file)
    assert.ok(
      second.some((d) => d.text.includes('"footer" is not in the markup')),
      `ожидали жёлтое про footer из несохранённой правки, ` +
        `получили: ${JSON.stringify(second)}`
    )

    // и диск при этом не тронут
    assert.ok(!fs.readFileSync(path.join(dir, file), 'utf8').includes('footer'))
  } finally {
    session.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('плагин красит ключи по смыслу, а не одинаково', async () => {
  const dir = makeFixture()
  const session = openSession(dir)
  const file = 'styles/card.styles.ts'
  const text = fs.readFileSync(path.join(dir, file), 'utf8')
  try {
    session.send('open', { file: path.join(dir, file) })
    const tokens = await session.classifications(file, text)
    // до плагина все три ключа были одним и тем же property
    assert.equal(tokens.get('display'), 'property')
    assert.equal(tokens.get('header'), 'type')
    assert.equal(tokens.get('h1'), 'type')
  } finally {
    session.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('правка разметки в соседнем проекте сразу меняет жёлтое стиля', async () => {
  // Разметка — в проекте приложения, стиль — в своём, как в боевом проекте.
  // Правка .tsx версию проекта стилей не двигает; раньше картину спасал
  // только срок годности в 1.5 с, теперь — переигрывание чтений.
  const dir = makeFixture({ split: true })
  const session = openSession(dir)
  const style = 'styles/card.styles.ts'
  const markup = 'card.tsx'
  try {
    session.send('open', { file: path.join(dir, markup) })
    session.send('open', { file: path.join(dir, style) })

    const before = await session.ourDiagnostics(style)
    assert.ok(
      before.some((d) => d.text.includes('"aside" is not in the markup')),
      `ожидали жёлтое про aside, получили: ${JSON.stringify(before)}`
    )

    // в разметку добавили aside — только в буфере, диск не тронут
    session.send('change', {
      file: path.join(dir, markup),
      line: 3,
      offset: 1,
      endLine: 3,
      endOffset: 1,
      insertString: '    <aside />\n',
    })
    const after = await session.ourDiagnostics(style)
    assert.ok(
      !after.some((d) => d.text.includes('aside')),
      `жёлтое про aside должно уйти сразу, получили: ${JSON.stringify(after)}`
    )
  } finally {
    session.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
