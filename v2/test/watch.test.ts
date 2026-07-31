// Тесты непрерывного режима — того цикла, на котором стоят и CLI,
// и плагин Vite.
//
// Проверяем три вещи, каждая из которых однажды была бы багом:
//   - правка стиля доезжает до пересборки;
//   - cssChanged честный: правка разметки, не меняющая CSS, не должна
//     дёргать перезагрузку страницы;
//   - собственный выхлоп не будит сборку (иначе она крутится вечно).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { watchProject, type WatchEvent } from '../src/watch.ts'

const makeApp = (): string => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'esm-watch-'))
  const write = (rel: string, text: string) => {
    const abs = path.join(root, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, text)
  }
  write(
    'esm-styles.config.ts',
    `export default {\n` +
      `  stylesPath: './styles',\n` +
      `  tokensPath: './tokens',\n` +
      `  outputPath: './css',\n` +
      `  floors: [{ name: 'components', include: 'components/' }],\n` +
      `}\n`
  )
  write(
    'card.tsx',
    `export const Card = () => (\n` +
      `  <article className="Card">\n` +
      `    <header><h1>заголовок</h1></header>\n` +
      `  </article>\n` +
      `)\n`
  )
  write(
    'styles/components/card.styles.ts',
    `export const Card = {\n  display: 'flex',\n} satisfies StyleOf<Markup.Card>\n`
  )
  return root
}

/** fs.watch на macOS взводится не мгновенно: правка, сделанная сразу
 *  после подписки, иногда теряется. Даём наблюдателю устояться. */
const settle = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 200))

/** Дождаться очередной сборки (или упасть по таймауту). */
const nextBuild = (events: WatchEvent[], after: number): Promise<WatchEvent> =>
  new Promise((resolve, reject) => {
    const started = Date.now()
    const tick = setInterval(() => {
      if (events.length > after) {
        clearInterval(tick)
        resolve(events[events.length - 1])
      } else if (Date.now() - started > 15_000) {
        clearInterval(tick)
        reject(new Error('пересборка не случилась за 15 с'))
      }
    }, 50)
  })

test('правка стиля пересобирает CSS, правка текста — нет', async () => {
  const root = makeApp()
  const events: WatchEvent[] = []
  const watcher = await watchProject({
    configPath: path.join(root, 'esm-styles.config.ts'),
    onBuild: (event) => events.push(event),
    onError: (error) => assert.fail(String(error)),
  })
  try {
    assert.equal(events.length, 1, 'стартовая сборка')
    assert.ok(events[0].cssChanged, 'на старте CSS появился')
    await settle()

    // правка стиля → CSS меняется
    const styleFile = path.join(root, 'styles/components/card.styles.ts')
    fs.writeFileSync(
      styleFile,
      `export const Card = {\n  display: 'grid',\n} satisfies StyleOf<Markup.Card>\n`
    )
    const afterStyle = await nextBuild(events, 1)
    assert.ok(afterStyle.cssChanged, 'правка стиля обязана менять CSS')
    await settle()
    assert.match(
      fs.readFileSync(path.join(root, 'css/components.css'), 'utf8'),
      /display: grid/
    )

    // правка текста в разметке → пересборка есть, CSS тот же
    const markup = path.join(root, 'card.tsx')
    fs.writeFileSync(
      markup,
      fs.readFileSync(markup, 'utf8').replace('заголовок', 'заглавие')
    )
    const afterText = await nextBuild(events, events.length)
    assert.equal(
      afterText.cssChanged,
      false,
      'правка текста не должна дёргать перезагрузку страницы'
    )
  } finally {
    watcher.close()
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('собственный выхлоп не будит сборку', async () => {
  const root = makeApp()
  const events: WatchEvent[] = []
  const watcher = await watchProject({
    configPath: path.join(root, 'esm-styles.config.ts'),
    onBuild: (event) => events.push(event),
  })
  try {
    // окружение и справочники — .ts рядом со стилями, ровно там,
    // куда смотрит watcher; если бы он их не помнил, сборка бы зациклилась
    assert.ok(
      fs.existsSync(path.join(root, 'styles/esm-styles-env.ts')),
      'окружение записано в наблюдаемую папку'
    )
    await new Promise((resolve) => setTimeout(resolve, 700))
    assert.equal(events.length, 1, `лишние пересборки: ${events.length - 1}`)
  } finally {
    watcher.close()
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('генерённые папки с точкой сборку не будят', async () => {
  const root = makeApp()
  const events: WatchEvent[] = []
  const watcher = await watchProject({
    configPath: path.join(root, 'esm-styles.config.ts'),
    onBuild: (event) => events.push(event),
  })
  try {
    // React Router переписывает .react-router/types на каждом старте,
    // Next — .next, Vite — .vite. Чужой генерённый код нас не касается
    const generated = path.join(root, '.react-router/types/app')
    fs.mkdirSync(generated, { recursive: true })
    fs.writeFileSync(path.join(generated, 'routes.ts'), 'export type X = 1\n')
    await new Promise((resolve) => setTimeout(resolve, 700))
    assert.equal(events.length, 1, `лишние пересборки: ${events.length - 1}`)
  } finally {
    watcher.close()
    fs.rmSync(root, { recursive: true, force: true })
  }
})
