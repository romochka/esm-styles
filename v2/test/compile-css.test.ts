// Тесты зрячего компилятора CSS (node:test, нативный TS).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  compileComponent,
  compileGlobal,
  printRules,
  type Rule,
} from '../src/compile-css.ts'
import type { SkeletonNode } from '../src/skeleton.ts'

const node = (
  tag: string,
  extra: Partial<SkeletonNode> = {}
): SkeletonNode => ({
  tag,
  classes: [],
  children: [],
  components: [],
  free: false,
  slot: false,
  ...extra,
})

const compile = (
  style: Record<string, unknown>,
  root: SkeletonNode,
  media: Record<string, string> = {}
): string => {
  const rules: Rule[] = []
  compileComponent('X', style, root, media, rules)
  return printRules(rules)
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

test('корень: tag.Name; вложенность — точные цепочки прямых потомков', () => {
  const css = compile(
    { article: { display: 'flex', header: { h1: { fontSize: '2rem' } } } },
    skeleton
  )
  assert.match(css, /article\.X \{\n  display: flex;\n\}/)
  assert.match(css, /article\.X > header > h1 \{\n  font-size: 2rem;\n\}/)
})

test('сокращённый путь разворачивается; неоднозначный — все совпадения', () => {
  const css = compile(
    { article: { img: { width: '1px' }, p: { margin: 0 } } },
    skeleton
  )
  assert.match(css, /article\.X > main > img \{/)
  assert.match(css, /article\.X > header > p, article\.X > main > p \{/)
})

test('классы, границы, псевдо, атрибуты', () => {
  const css = compile(
    {
      article: {
        compact: { gap: '1rem' },
        Byline: { marginTop: '1rem' },
        ':hover': { opacity: 0.5 },
        '[hidden]': { display: 'none' },
      },
    },
    skeleton
  )
  assert.match(css, /article\.X\.compact \{/)
  assert.match(css, /article\.X > \.Byline \{/)
  assert.match(css, /article\.X:hover \{/)
  assert.match(css, /article\.X\[hidden\] \{/)
})

test('картезиана запятых с разворачиванием каждой части', () => {
  const css = compile(
    { article: { 'header, main': { padding: 0 } } },
    skeleton
  )
  assert.match(css, /article\.X > header, article\.X > main \{/)
})

test('шорткаты: at-правило и селектор-предок', () => {
  const css = compile(
    {
      article: {
        '@mobile': { gap: 0 },
        '@dim': { opacity: 0.8 },
      },
    },
    skeleton,
    { '@mobile': '@media (max-width: 767px)', '@dim': '.dim-mode' }
  )
  assert.match(css, /@media \(max-width: 767px\) \{\n  article\.X \{\n    gap: 0;/)
  assert.match(css, /\.dim-mode article\.X \{\n  opacity: 0.8;/)
})

test('соседи: + и ~, свободный режим внутри', () => {
  const css = compile(
    {
      article: {
        header: { '+ p': { marginTop: 0 } },
        '~ aside': { note: { color: 'red' } },
      },
    },
    skeleton
  )
  assert.match(css, /article\.X > header \+ p \{\n  margin-top: 0;/)
  assert.match(css, /article\.X ~ aside \.note \{\n  color: red;/)
})

test('@keyframes и @property на корне экспорта', () => {
  const css = compile(
    {
      '@keyframes appear': { from: { opacity: 0 }, to: { opacity: 1 } },
      '@property --gap': { syntax: '<length>', inherits: true, initialValue: '1rem' },
      article: {},
    },
    skeleton
  )
  assert.match(css, /@keyframes appear \{\n  from \{\n    opacity: 0;/)
  assert.match(css, /@property --gap \{\n  syntax: "<length>";\n  inherits: true;\n  initial-value: 1rem;/)
})

test('значения: пустая строка цитируется, числа и вендорные свойства', () => {
  const css = compile(
    {
      article: {
        '::before': { content: '' },
        WebkitUserSelect: 'none',
        lineHeight: 1.5,
        '--custom-prop': '3px',
      },
    },
    skeleton
  )
  assert.match(css, /content: "";/)
  assert.match(css, /-webkit-user-select: none;/)
  assert.match(css, /line-height: 1.5;/)
  assert.match(css, /--custom-prop: 3px;/)
})

test('зона контента: потомковые селекторы, теги и классы различаются', () => {
  const free = node('article', {
    children: [node('section', { classes: ['prose'], free: true })],
  })
  const css = compile(
    { article: { section: { prose: { h2: { margin: 0 }, callout: { color: 'red' } } } } },
    free
  )
  assert.match(css, /article\.X > section\.prose h2 \{/)
  assert.match(css, /article\.X > section\.prose \.callout \{/)
})

test('глобальные стили: *, картезиана, теги и классы', () => {
  const rules: Rule[] = []
  compileGlobal(
    {
      '*': { boxSizing: 'border-box' },
      'h1, h2': { margin: 0 },
      body: { sideNote: { color: 'red' } },
    },
    {},
    rules
  )
  const css = printRules(rules)
  assert.match(css, /^\* \{/m)
  assert.match(css, /h1, h2 \{/)
  assert.match(css, /body \.side-note \{/)
})
