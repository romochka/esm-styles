// Тесты склейки правил-близнецов.
//
// Склейка законна ровно тогда, когда она никого не двигает — то есть только
// у соседей. Всё остальное здесь проверяется на «не склеилось»: спутать
// правила разных at-контекстов или с разными телами дороже, чем не склеить.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeTwins } from '../src/merge-twins.ts'
import type { Rule } from '../src/compile-css.ts'

const rule = (selector: string, decls: string[], at: string[] = []): Rule => ({
  kind: 'style',
  at,
  selectors: [selector],
  decls,
})

test('соседи с одинаковым телом становятся списком селекторов', () => {
  const out = mergeTwins([
    rule('.a', ['color: red;']),
    rule('.b', ['color: red;']),
    rule('.c', ['color: blue;']),
  ])
  assert.equal(out.length, 2)
  assert.deepEqual(out[0].kind === 'style' ? out[0].selectors : [], ['.a', '.b'])
})

test('не соседей не трогаем — их перенос меняет порядок', () => {
  const out = mergeTwins([
    rule('.a', ['color: red;']),
    rule('.b', ['color: blue;']),
    rule('.c', ['color: red;']),
  ])
  assert.equal(out.length, 3)
})

test('разные at-контексты не склеиваются', () => {
  const out = mergeTwins([
    rule('.a', ['color: red;'], ['@media (min-width: 700px)']),
    rule('.b', ['color: red;']),
  ])
  assert.equal(out.length, 2)
})

test('порядок объявлений внутри тела имеет значение', () => {
  const out = mergeTwins([
    rule('.a', ['color: red;', 'margin: 0;']),
    rule('.b', ['margin: 0;', 'color: red;']),
  ])
  assert.equal(out.length, 2)
})

test('блоки (@keyframes) склейку прерывают', () => {
  const out = mergeTwins([
    rule('.a', ['color: red;']),
    { kind: 'block', at: [], lines: ['@keyframes x { from { opacity: 0 } }'] },
    rule('.b', ['color: red;']),
  ])
  assert.equal(out.length, 3)
})

test('повтор одного и того же селектора не задваивается', () => {
  const out = mergeTwins([
    rule('.a', ['color: red;']),
    rule('.a', ['color: red;']),
  ])
  assert.deepEqual(out[0].kind === 'style' ? out[0].selectors : [], ['.a'])
})
