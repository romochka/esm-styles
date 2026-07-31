// Тесты `cl` — и вместе с ними главного договора об именах классов.
//
// Имя класса живёт в двух формах: camelCase в коде (там его видят типы
// и автодополнение) и kebab-case в CSS. Значит в DOM обязана попасть
// kebab-форма — иначе селектор не совпадёт ни с чем. За это отвечает `cl`,
// и договор держится ровно до тех пор, пока обе стороны кебабят одинаково.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cl } from '../src/cl.ts'

test('ключи объекта приводятся к той же форме, что и в селекторе', () => {
  const isNavigating = true
  const urgent = true
  assert.equal(cl('Island', { isNavigating, urgent }), 'Island is-navigating urgent')
})

test('PascalCase не трогаем — это граница компонента, а не класс', () => {
  assert.equal(cl({ Story: true }), 'Story')
})

test('строки идут как написаны: их пишет автор, а не мы', () => {
  // сюда попадают и вычисляемые значения ('search', route), которые кебабить
  // нельзя — они не имена из кода, а данные
  assert.equal(cl('Island', 'is-navigating'), 'Island is-navigating')
  assert.equal(cl('Island', 'search'), 'Island search')
})

test('ложные значения отбрасываются', () => {
  assert.equal(cl('Card', { urgent: false }), 'Card')
  assert.equal(cl(undefined, null, false), undefined)
})

test('значение-строка в объекте — это класс, а не имя ключа', () => {
  // { size: 'large' } значит класс large: ключ здесь — имя пропа
  assert.equal(cl({ size: 'large' }), 'large')
})
