// Тесты обнуления веса предков.
//
// Проверяем два свойства: отбор не изменился (в селекторе те же шаги
// в том же порядке, просто часть завёрнута) и вес стал весом последнего
// шага — того самого, о котором автор написал ключ.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { flattenSelector } from '../src/flat-specificity.ts'

/** Грубый счётчик специфичности: `:where(...)` не считается. */
const weigh = (selector: string): [number, number] => {
  const bare = selector.replace(/:where\([^()]*(\([^()]*\))?[^()]*\)/g, '')
  const classes =
    (bare.match(/\.[\w-]+/g) ?? []).length +
    (bare.match(/\[[^\]]*\]/g) ?? []).length +
    (bare.match(/(?<!:):(?!:)[a-z-]+/g) ?? []).length
  const elements = (bare.match(/(?:^|[\s>+~])([a-z][\w-]*)/g) ?? []).length
  return [classes, elements]
}

test('вес становится весом последнего шага', () => {
  assert.deepEqual(weigh('nav.Island > div > section > time'), [1, 4])
  assert.deepEqual(
    weigh(flattenSelector('nav.Island > div > section > time')),
    [0, 1]
  )
})

test('вариант по-прежнему тяжелее базового правила', () => {
  const base = flattenSelector('nav.Island > div > section')
  const variant = flattenSelector('nav.Island > div > section.active')
  assert.deepEqual(weigh(base), [0, 1])
  assert.deepEqual(weigh(variant), [1, 1])
})

test('шаги и их порядок сохраняются', () => {
  assert.equal(
    flattenSelector('nav.Island > div > section > time'),
    ':where(nav.Island > div > section) > time'
  )
  // потомковый комбинатор
  assert.equal(
    flattenSelector('.layout > article h1'),
    ':where(.layout > article) h1'
  )
  // сосед: «C после B, где B — ребёнок A» остаётся тем же утверждением
  assert.equal(
    flattenSelector('.a > .b + .c'),
    ':where(.a > .b) + .c'
  )
})

test('одиночный селектор не трогаем — предков нет', () => {
  assert.equal(flattenSelector('nav.Island'), 'nav.Island')
  assert.equal(flattenSelector('*'), '*')
})

test('внутренние комбинаторы селектора не путают разбор', () => {
  assert.equal(
    flattenSelector('body:has(div.layout.search) > div.holder > div'),
    ':where(body:has(div.layout.search) > div.holder) > div'
  )
})
