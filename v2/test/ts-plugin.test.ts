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

/** Проект-фикстура: разметка, стили с заведомым жёлтым и tsconfig с плагином. */
const makeFixture = (): string => {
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
    })
  )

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
        body?: unknown
      }
      if (message.type !== 'event') continue
      const index = waiters.findIndex((w) => w.event === message.event)
      if (index >= 0) waiters.splice(index, 1)[0].resolve(message.body)
    }
  })

  let seq = 0
  const send = (command: string, args: unknown) => {
    child.stdin!.write(
      `${JSON.stringify({ seq: ++seq, type: 'request', command, arguments: args })}\n`
    )
  }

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

  return { send, ourDiagnostics, close: () => child.kill() }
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
      first.some((d) => d.text.includes('«aside» не найден в разметке')),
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
      second.some((d) => d.text.includes('«footer» не найден в разметке')),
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
