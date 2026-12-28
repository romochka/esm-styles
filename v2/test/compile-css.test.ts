// Тесты зрячего компилятора CSS (node:test, нативный TS).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  compileComponent,
  compileGlobal,
  printRules,
  type Media,
  type Rule,
} from '../src/compile-css.ts'
import type { SkeletonNode } from '../src/skeleton.ts'
import { themeShortcuts } from '../src/shortcuts.ts'

const node = (
  tag: string,
  extra: Partial<SkeletonNode> = {}
): SkeletonNode => ({
  tag,
  classes: [],
  children: [],
  components: [],
  free: false,
  openClasses: false,
  slot: false,
  ...extra,
})

const compile = (
  style: Record<string, unknown>,
  root: SkeletonNode,
  media: Media = {}
): string => {
  const rules: Rule[] = []
  compileComponent('X', style, root, media, rules)
  // плоско: эти тесты про селекторы, а не про печать — вложенность
  // проверяется отдельно, в nest-css.test.ts
  return printRules(rules, false)
}

const skeleton = node('article', {
  classes: ['compact'],
  children: [
    node('header', { children: [node('h1'), node('p')] }),
    node('main', {
      children: [node('img'), node('p')],
      components: [{ name: 'Byline' }],
    }),
  ],
})

test('экспорт — сам корень: tag.Name, вложенность — цепочки прямых потомков', () => {
  const css = compile(
    { display: 'flex', header: { h1: { fontSize: '2rem' } } },
    skeleton
  )
  assert.match(css, /article\.X \{\n  display: flex;\n\}/)
  assert.match(css, /article\.X > header > h1 \{\n  font-size: 2rem;\n\}/)
})

test('сокращённый путь разворачивается; неоднозначный — все совпадения', () => {
  const css = compile({ img: { width: '1px' }, p: { margin: 0 } }, skeleton)
  assert.match(css, /article\.X > main > img \{/)
  assert.match(css, /article\.X > header > p, article\.X > main > p \{/)
})

test('ключ вне скелета: тег — потомок, camelCase — класс на текущем', () => {
  const css = compile(
    { aside: { width: '25%' }, todayOnly: { color: 'red' } },
    skeleton
  )
  assert.match(css, /article\.X > aside \{/)
  assert.match(css, /article\.X\.today-only \{/)
})

test('класс вне скелета не меняет элемент: дети находятся дальше', () => {
  const css = compile({ todayOnly: { header: { margin: 0 } } }, skeleton)
  assert.match(css, /article\.X\.today-only > header \{/)
})

test('классы, границы, псевдо, атрибуты', () => {
  const css = compile(
    {
      compact: { gap: '1rem' },
      Byline: { marginTop: '1rem' },
      ':hover': { opacity: 0.5 },
      '[hidden]': { display: 'none' },
    },
    skeleton
  )
  assert.match(css, /article\.X\.compact \{/)
  // граница ищется по скелету, как тег: Byline использован внутри main,
  // поэтому путь восстанавливается, где бы ключ ни стоял
  assert.match(css, /article\.X > main > \.Byline \{/)
  assert.match(css, /article\.X:hover \{/)
  assert.match(css, /article\.X\[hidden\] \{/)
})

test('граница: на своём месте — прямой ребёнок, вне разметки — потомок', () => {
  const css = compile(
    { main: { Byline: { order: 1 } }, Ghost: { color: 'red' } },
    skeleton
  )
  assert.match(css, /article\.X > main > \.Byline \{/)
  // компонента нет в разметке: автор знает больше — потомок, плюс жёлтое
  assert.match(css, /article\.X \.Ghost \{/)
})

test('картезиана запятых с разворачиванием каждой части', () => {
  const css = compile({ 'header, main': { padding: 0 } }, skeleton)
  assert.match(css, /article\.X > header, article\.X > main \{/)
})

test('шорткаты: at-правило и селектор-предок', () => {
  const css = compile(
    {
      '@mobile': { gap: 0 },
      '@dim': { opacity: 0.8 },
    },
    skeleton,
    { '@mobile': '@media (max-width: 767px)', '@dim': '.dim-mode' }
  )
  assert.match(css, /@media \(max-width: 767px\) \{\n  article\.X \{\n    gap: 0;/)
  assert.match(css, /\.dim-mode article\.X \{\n  opacity: 0.8;/)
})

test('тема из коллекции: ручная ветка и системная, одного веса', () => {
  const media = themeShortcuts({
    colorScheme: true,
    modes: { light: { selector: '.light' }, dark: { selector: '.dark' } },
  })
  const css = compile({ '@dark': { header: { opacity: 0.5 } } }, skeleton, media)
  assert.match(css, /^:root\.dark article\.X > header \{\n  opacity: 0.5;/m)
  assert.match(
    css,
    /@media \(prefers-color-scheme: dark\) \{\n  :root:not\(\.light\) article\.X > header \{\n    opacity: 0.5;/
  )
})

test('шорткат-предок в глобальных стилях: дальше — потомок, не ребёнок', () => {
  const rules: Rule[] = []
  compileGlobal(
    { '@dim': { color: 'gray', a: { color: 'red' }, 'h2.x': { gap: 0 } } },
    { '@dim': '.dim' },
    rules
  )
  const css = printRules(rules, false)
  assert.match(css, /^\.dim \{\n  color: gray;/m)
  assert.match(css, /^\.dim a \{/m)
  assert.match(css, /^\.dim h2\.x \{/m)
})

test('имя тега — всегда тег, даже если на элементе есть класс-тёзка', () => {
  const panel = node('div', {
    classes: ['header', 'outline'],
    children: [node('header')],
  })
  const css = compile(
    {
      header: { color: 'red' },
      '.header': { color: 'blue' },
      outline: { gap: 0 }, // тёзка свойства: значение-объект — значит, класс
    },
    panel
  )
  assert.match(css, /^div\.X > header \{\n  color: red;/m)
  assert.match(css, /^div\.X\.header \{\n  color: blue;/m)
  assert.match(css, /^div\.X\.outline \{\n  gap: 0;/m)
  // без ребёнка <header> — всё равно тег, а не класс текущего элемента
  const alone = compile({ header: { color: 'red' } }, node('div', { classes: ['header'] }))
  assert.match(alone, /^div\.X > header \{/m)
})

test('соседи: + и ~; внутри мы стоим на элементе соседа', () => {
  const css = compile(
    {
      header: { '+ p': { marginTop: 0 } },
      '~ aside': { note: { color: 'red' } },
    },
    skeleton
  )
  assert.match(css, /article\.X > header \+ p \{\n  margin-top: 0;/)
  // класс — на текущем элементе, как и везде вне зоны контента
  assert.match(css, /article\.X ~ aside\.note \{\n  color: red;/)
})

test('@keyframes и @property на корне экспорта', () => {
  const css = compile(
    {
      '@keyframes appear': { from: { opacity: 0 }, to: { opacity: 1 } },
      '@property --gap': { syntax: '<length>', inherits: true, initialValue: '1rem' },
    },
    skeleton
  )
  assert.match(css, /@keyframes appear \{\n  from \{\n    opacity: 0;/)
  assert.match(css, /@property --gap \{\n  syntax: "<length>";\n  inherits: true;\n  initial-value: 1rem;/)
})

test('значения: пустая строка цитируется, числа и вендорные свойства', () => {
  const css = compile(
    {
      '::before': { content: '' },
      WebkitUserSelect: 'none',
      lineHeight: 1.5,
      '--custom-prop': '3px',
    },
    skeleton
  )
  assert.match(css, /content: "";/)
  assert.match(css, /-webkit-user-select: none;/)
  assert.match(css, /line-height: 1.5;/)
  assert.match(css, /--custom-prop: 3px;/)
})

test('зона контента: тег — потомок, класс — на текущем элементе', () => {
  const free = node('article', {
    children: [node('section', { classes: ['prose'], free: true })],
  })
  const css = compile(
    {
      section: {
        prose: {
          h2: { margin: 0 }, // прямой ребёнок: глубину не гадаем
          callout: { color: 'red' }, // класс — на самой prose
          ' .note': { color: 'blue' }, // потомок — только явным комбинатором
          'h2.highlight': { color: 'green' }, // готовый селектор без комбинатора — тоже ребёнок
        },
      },
    },
    free
  )
  assert.match(css, /article\.X > section\.prose > h2 \{/)
  assert.match(css, /article\.X > section\.prose\.callout \{/)
  assert.match(css, /article\.X > section\.prose \.note \{/)
  assert.match(css, /article\.X > section\.prose > h2\.highlight \{/)
})

test('глобальные стили: *, картезиана, теги и классы', () => {
  const rules: Rule[] = []
  compileGlobal(
    {
      '*': { boxSizing: 'border-box' },
      'h1, h2': { margin: 0 },
      // класс — на текущем элементе и здесь: правило одно на всех
      body: { sideNote: { color: 'red' }, ' .aside-note': { color: 'blue' } },
    },
    {},
    rules
  )
  const css = printRules(rules, false)
  assert.match(css, /^\* \{/m)
  assert.match(css, /h1, h2 \{/)
  assert.match(css, /body\.side-note \{/)
  assert.match(css, /body \.aside-note \{/)
})

// --- отбор файлов этажа ------------------------------------------------------

import { matchesInclude } from '../src/emit-css.ts'

test('include: префикс без масок, точность с масками', () => {
  // как было: префикс берёт всё поддерево
  assert.equal(matchesInclude('island/index.styles.ts', 'island/'), true)
  assert.equal(matchesInclude('island/desktop/dial.styles.ts', 'island/'), true)
  // свой уровень против поддерева — этажи умеют быть вложенными
  assert.equal(matchesInclude('island/index.styles.ts', 'island/*'), true)
  assert.equal(matchesInclude('island/desktop/dial.styles.ts', 'island/*'), false)
  assert.equal(
    matchesInclude('island/desktop/dial.styles.ts', 'island/desktop/**'),
    true
  )
  assert.equal(matchesInclude('layout/home.styles.ts', 'island/**'), false)
  // пустой include — весь stylesPath (один этаж на проект)
  assert.equal(matchesInclude('any/where.styles.ts', ''), true)
})

// --- ключ-список: запятая внутри скобок — часть селектора -------------------

test('запятая внутри :where/:not не рвёт ключ, псевдокласс — к целому', () => {
  const rules: Rule[] = []
  compileGlobal(
    {
      ':where(a:not(.button-like, .button-like a), button.text-like)': {
        '@hover': { ':where(:hover)': { color: 'red' } },
      },
      ':is(h1, h2) + p': { marginBlockStart: 0 },
    },
    { '@hover': '@media (hover: hover)' },
    rules
  )
  const css = printRules(rules, false)
  assert.ok(
    css.includes(
      ':where(a:not(.button-like, .button-like a), button.text-like):where(:hover) {'
    ),
    css
  )
  assert.ok(css.includes(':is(h1, h2) + p {'), css)
  assert.equal(css.match(/\{/g)!.length, 3, css) // @media + два правила
})

test('запятая верхнего уровня по-прежнему делит ключ на части', () => {
  const rules: Rule[] = []
  compileGlobal(
    { ':where(a), :where(b)': { ':hover': { color: 'red' } } },
    {},
    rules
  )
  const css = printRules(rules, false)
  assert.ok(css.includes(':where(a):hover, :where(b):hover {'), css)
})
