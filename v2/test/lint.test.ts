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
import { lintProject, type KeyToken } from '../src/lint-core.ts'

/** Приложение на диске: разметка в корне, стили в styles/. */
const lint = (files: Record<string, string>, onKey?: (t: KeyToken) => void) => {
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
      onKey,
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
  assert.match(found[0], /there is no CSS property "colrr"/)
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
  assert.match(found[0], /there is no CSS property "colrr"/)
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
  assert.match(found[0], /there is no CSS property "test1"/)
})

test('ключи размечаются по смыслу — тем же разбором, что и селекторы', () => {
  const seen = new Map<string, string>()
  const text =
    `export const Card = {\n` +
    `  display: 'flex',\n` + // свойство
    `  urgent: { color: 'red' },\n` + // класс текущего элемента
    `  header: { h1: { fontSize: '2rem' } },\n` + // теги
    `  h1: { lineHeight: 1.2 },\n` + // прыжок через уровень — тоже тег
    `  Byline: { marginTop: 0 },\n` + // граница компонента
    `  ':hover': { color: 'blue' },\n` + // служебный
    `} satisfies StyleOf<Markup.Card>\n`
  lint(
    {
      'card.tsx': `
        export const Card = ({ urgent }: { urgent: boolean }) => (
          <article className={\`Card \${urgent ? 'urgent' : ''}\`}>
            <header><h1>заголовок</h1></header>
            <Byline />
          </article>
        )
      `,
      'styles/card.styles.ts': text,
    },
    (token) => seen.set(text.slice(token.start, token.start + token.length), token.kind)
  )

  assert.equal(seen.get('display'), 'property')
  assert.equal(seen.get('urgent'), 'class')
  assert.equal(seen.get('header'), 'tag')
  assert.equal(seen.get('h1'), 'tag')
  assert.equal(seen.get('Byline'), 'boundary')
  assert.equal(seen.get("':hover'"), 'special')
})

test('класс, написанный в разметке camelCase, до CSS не доживает', () => {
  // компилятор кебабит имена (isLoading → .is-loading), а в DOM остаётся
  // написанное: правило не совпадёт ни с чем, и молчать об этом нельзя
  const found = errors(
    lint({
      'card.tsx': `
        export const Card = () => (
          <article className="Card isLoading">
            <header><h1>title</h1></header>
          </article>
        )
      `,
      'styles/card.styles.ts':
        `export const Card = {\n` +
        `  isLoading: { opacity: 0.5 },\n` +
        `} satisfies StyleOf<Markup.Card>\n`,
    })
  )
  assert.equal(found.length, 1)
  assert.match(found[0], /"isLoading".*"\.is-loading"/)
})

test('kebab в разметке — законно, объектная форма cl — тоже', () => {
  const found = errors(
    lint({
      'card.tsx': `
        export const Card = ({ isLoading }: { isLoading: boolean }) => (
          <article className={cl('Card', { isLoading })}>
            <div className="side-content" />
          </article>
        )
      `,
      'styles/card.styles.ts':
        `export const Card = {\n` +
        `  isLoading: { opacity: 0.5 },\n` +
        `  sideContent: { color: 'red' },\n` +
        `} satisfies StyleOf<Markup.Card>\n`,
    })
  )
  assert.deepEqual(found, [])
})

test('чужой компонент без своей пары — селектор, который ни с чем не совпадёт', () => {
  // Так на боевом сайте умерли все правила для react-router'овского <Link>:
  // компилятор выпустил ".Link", а в DOM там обычный <a> без класса
  const found = lint({
    'nav.tsx': `
      import { Link } from 'react-router'
      export const Nav = () => (
        <nav className="Nav"><Link to="/">home</Link></nav>
      )
    `,
    'styles/nav.styles.ts':
      `export const Nav = {\n` +
      `  Link: { color: 'red' },\n` +
      `} satisfies StyleOf<Markup.Nav>\n`,
  }).map((w) => w.message)
  assert.equal(found.length, 1)
  assert.match(found[0], /"Link" is used here but is not a style boundary/)
  assert.match(found[0], /renders: \{ Link: 'a' \}/)
})

test('но если класс-имя проставлен в месте использования — молчим', () => {
  const found = lint({
    'nav.tsx': `
      import { Link } from 'react-router'
      export const Nav = () => (
        <nav className="Nav"><Link className="Link" to="/">home</Link></nav>
      )
    `,
    'styles/nav.styles.ts':
      `export const Nav = {\n` +
      `  Link: { color: 'red' },\n` +
      `} satisfies StyleOf<Markup.Nav>\n`,
  }).map((w) => w.message)
  assert.deepEqual(found, [])
})

test('пара без разметки не пропадает молча', () => {
  const messages = lint({
    'card.tsx': `
      export const Plain = () => <div className="inner" />
      export const Hidden = () => render()
    `,
    'styles/card.styles.ts': `
      export const Plain = { gap: 0 } satisfies StyleOf<Markup.Plain>
      export const Hidden = { gap: 0 } satisfies StyleOf<Markup.Hidden>
    `,
  }).map((w) => w.message)
  assert.ok(messages.some((m) => /^Plain: .*transparent/.test(m)))
  assert.ok(messages.some((m) => /^Hidden: no markup found/.test(m)))
})

test('имя тега — тег: класс-тёзка на элементе ключ не перехватывает', () => {
  const warnings = lint({
    'panel.tsx': `
      export const Panel = () => (
        <div className="Panel header">
          <header><h2 /></header>
        </div>
      )
      export const Bare = () => <div className="Bare header"><p /></div>
    `,
    'styles/panel.styles.ts': `
      export const Panel = { header: { color: 'red' } } satisfies StyleOf<Markup.Panel>
      export const Bare = { header: { color: 'red' } } satisfies StyleOf<Markup.Bare>
    `,
  })
  const messages = warnings.map((w) => w.message)
  // ключ ушёл в ребёнка <header>, а не в класс на div
  assert.ok(!messages.some((m) => /shares its name/.test(m)))
  // у Bare ребёнка нет — подсказка про точку
  assert.ok(
    messages.some((m) => /^Bare: "header" is not in the markup.*'\.header'/.test(m))
  )
})
