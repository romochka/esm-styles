// Тесты выноса общих префиксов.
//
// Главная проверка одна и она же — определение правильности: если развернуть
// вложенность обратно, обязан получиться ровно исходный список правил,
// в том же порядке и с теми же селекторами. Всё остальное (насколько короче,
// красиво ли легло) — вопрос выгоды, а не корректности.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  splitList,
  splitSteps,
  joinSteps,
  nestRules,
  type Nested,
  type StyleRule,
} from '../src/nest-css.ts'

/** Развернуть дерево обратно в плоский список — как это сделает браузер. */
const flatten = (nodes: Nested[], prefix = ''): StyleRule[] => {
  const out: StyleRule[] = []
  for (const node of nodes) {
    if (node.kind === 'decls') {
      out.push({ selectors: [prefix], decls: node.decls })
      continue
    }
    if (node.kind === 'rule') {
      out.push({
        selectors: node.selectors.map((s) => resolve(prefix, s)),
        decls: node.decls,
      })
      continue
    }
    out.push(...flatten(node.children, resolve(prefix, node.prefix)))
  }
  return out
}

/** Вложенный селектор в контексте родителя: '&' — это родитель,
 *  относительный (начинается с комбинатора) — родитель плюс комбинатор,
 *  голый — потомок. */
const resolve = (parent: string, selector: string): string => {
  if (!parent) return selector
  if (selector.startsWith('&')) {
    return `${parent}${selector.slice(1)}`.replace(/\s+/g, ' ').trim()
  }
  return `${parent} ${selector}`.replace(/\s+/g, ' ').trim()
}

const roundTrip = (selectors: string[]): void => {
  const rules: StyleRule[] = selectors.map((s, i) => ({
    selectors: s.split(', '),
    decls: [`--n: ${i};`],
  }))
  const back = flatten(nestRules(rules))
  assert.deepEqual(
    back.map((r) => r.selectors.join(', ')),
    selectors,
    'развёрнутая вложенность разошлась с исходником'
  )
}

test('разбор селектора на шаги обратим', () => {
  for (const selector of [
    'nav.Island',
    'nav.Island > div > section.Edition',
    '.layout > article h1',
    'section.Serp > ol > li > article.doc > h2 .highlight',
    '.a:nth-child(2):not(:has(a > b)) > .y:hover',
    'input[placeholder="a > b"] + label',
    'main > section ~ aside',
  ]) {
    assert.equal(joinSteps(splitSteps(selector)), selector, selector)
  }
})

test('вложенность разворачивается в исходные селекторы', () => {
  roundTrip([
    'section.Serp > ol > li > article.doc > h2',
    'section.Serp > ol > li > article.doc > address',
    'section.Serp > ol > li > article.doc > time',
    'section.Serp > ol > li > footer',
    'nav.Island > div',
  ])
})

test('порядок правил не меняется', () => {
  // чередование — самый опасный случай: сгруппировать несоседние правила
  // значит переставить их и, при равной специфичности, сменить победителя
  roundTrip([
    '.a > .x',
    '.b > .x',
    '.a > .y',
    '.b > .y',
    '.a > .z',
  ])
})

test('комма-правила и потомки тоже разворачиваются', () => {
  roundTrip([
    '.card > header > h1, .card > header > h2',
    '.card > header > p',
    '.card aside',
    '.card aside > ul',
  ])
})

test('группируем только когда это короче', () => {
  // два правила с коротким общим префиксом: обёртка съест выигрыш
  const nodes = nestRules([
    { selectors: ['a > b'], decls: ['color: red;'] },
    { selectors: ['a > c'], decls: ['color: blue;'] },
  ])
  assert.deepEqual(
    nodes.map((n) => n.kind),
    ['rule', 'rule']
  )
})

test('длинный общий префикс выносится', () => {
  const nodes = nestRules([
    { selectors: ['section.Serp > ol > li > article.doc > h2'], decls: ['a: 1;'] },
    { selectors: ['section.Serp > ol > li > article.doc > time'], decls: ['b: 2;'] },
  ])
  assert.equal(nodes.length, 1)
  assert.equal(nodes[0].kind, 'group')
  assert.equal(
    nodes[0].kind === 'group' ? nodes[0].prefix : '',
    'section.Serp > ol > li > article.doc'
  )
})

test('объявления корня уезжают внутрь группы, а не дублируют префикс', () => {
  const nodes = nestRules([
    { selectors: ['address.Byline'], decls: ['display: flex;'] },
    { selectors: ['address.Byline > img'], decls: ['width: 2rem;'] },
    { selectors: ['address.Byline > b'], decls: ['font-weight: 600;'] },
  ])
  assert.equal(nodes.length, 1)
  assert.equal(nodes[0].kind, 'group')
  assert.deepEqual(
    nodes[0].kind === 'group' ? nodes[0].children.map((c) => c.kind) : [],
    ['decls', 'rule', 'rule']
  )
  // и разворачивается обратно в те же три правила
  assert.deepEqual(
    flatten(nodes).map((r) => r.selectors.join(', ')),
    ['address.Byline', 'address.Byline > img', 'address.Byline > b']
  )
})

test('объявления родителя после вложенного правила не всплывают', () => {
  // Порядок здесь и есть смысл: третье правило стоит ПОСЛЕ вложенного,
  // и втащить его в ту же группу значит поднять наверх — минификаторы
  // сливают такой блок с объявлениями родителя. Поймано сверкой на боевом.
  roundTrip([
    'section.Serp > ol',
    'section.Serp > ol > li',
    'section.Serp > ol',
    'section.Serp > ol > li > article',
  ])
})

test('список делится только по запятым верхнего уровня', () => {
  assert.deepEqual(splitList('h1, h2'), ['h1', 'h2'])
  assert.deepEqual(splitList(':is(h1, h2) + p'), [':is(h1, h2) + p'])
  assert.deepEqual(
    splitList(':where(a:not(.x, .x a), button.y), p'),
    [':where(a:not(.x, .x a), button.y)', 'p']
  )
  assert.deepEqual(splitList('a[title="a, b"], [data-x=\'1,2\']'), [
    'a[title="a, b"]',
    "[data-x='1,2']",
  ])
  assert.deepEqual(splitList('a, , b'), ['a', 'b'])
})
