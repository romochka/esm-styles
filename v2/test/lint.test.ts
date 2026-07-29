// Тесты зрячего линтера — про его главную обязанность: держать красное
// там, где типы молчат.
//
// Молчат они в трёх местах, и все три однажды оказались дырявыми: за
// сокращённым прыжком и за явным комбинатором ключ ведёт в свободный узел
// (AnyTag → Free), а глобальные стили — свободный узел целиком. Свободный
// узел не знает ИМЁН свойств, поэтому опечатка в имени — наша забота.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { loadProject } from '../src/pipeline.ts'
import { lintProject } from '../src/lint-core.ts'

/** Приложение на диске: разметка в корне, стили в styles/. */
const lint = (files: Record<string, string>) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'esm-lint-'))
  for (const [rel, text] of Object.entries(files)) {
    const abs = path.join(root, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, text)
  }
  try {
    return lintProject(loadProject(root), {
      appRoot: root,
      stylesDir: path.join(root, 'styles'),
      cwd: root,
    })
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

const errors = (warnings: { message: string; severity?: string }[]) =>
  warnings.filter((w) => w.severity === 'error').map((w) => w.message)

const card = `
  export const Card = () => (
    <article className="Card">
      <header><h1>заголовок</h1></header>
    </article>
  )
`

test('за сокращённым прыжком имя свойства проверяем мы', () => {
  // h1 лежит под header — прыжок через уровень, в типах это Free
  const found = errors(
    lint({
      'card.tsx': card,
      'styles/card.styles.ts':
        `export const Card = {\n` +
        `  h1: { colrr: 'x' },\n` +
        `} satisfies StyleOf<Markup.Card>\n`,
    })
  )
  assert.equal(found.length, 1)
  assert.match(found[0], /нет CSS-свойства «colrr»/)
})

test('на точном узле имя свойства держит tsc, линтер молчит', () => {
  // header — прямой ребёнок, тип точный: дубль красного не нужен
  const found = errors(
    lint({
      'card.tsx': card,
      'styles/card.styles.ts':
        `export const Card = {\n` +
        `  header: { colrr: 'x' },\n` +
        `} satisfies StyleOf<Markup.Card>\n`,
    })
  )
  assert.deepEqual(found, [])
})

test('за явным комбинатором имя свойства проверяем мы', () => {
  const found = errors(
    lint({
      'card.tsx': card,
      'styles/card.styles.ts':
        `export const Card = {\n` +
        `  ' .tools': { colrr: 'x' },\n` +
        `} satisfies StyleOf<Markup.Card>\n`,
    })
  )
  assert.equal(found.length, 1)
  assert.match(found[0], /нет CSS-свойства «colrr»/)
})

test('глобальные стили тоже проверяются на имена свойств', () => {
  const found = errors(
    lint({
      'card.tsx': card,
      'styles/card.styles.ts':
        `export const Card = {} satisfies StyleOf<Markup.Card>\n`,
      'styles/global.styles.ts':
        `export const style = {\n` +
        `  pill: {\n` +
        `    test1: 'x',\n` + // примитив на месте свойства — ошибка
        `    test2: {},\n` + // объект — вложенный селектор, законно
        `    color: 'red',\n` +
        `  },\n` +
        `} satisfies GlobalStyle\n`,
    })
  )
  assert.equal(found.length, 1)
  assert.match(found[0], /нет CSS-свойства «test1»/)
})
