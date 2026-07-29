// esm-styles v2 — вес правила равен весу его последнего шага.
//
// Зрячий компилятор строит точный путь по скелету, и вместе с длиной пути
// растёт специфичность — взятая из глубины ЧУЖОЙ разметки, а не из намерения
// автора. Появился лишний div в обёртке — правило стало тяжелее, хотя автор
// не писал ничего нового. Переопределить такое снаружи тем труднее, чем
// глубже элемент лежит, что бессмысленно.
//
// Лечится точно и без допущений: цепочка предков заворачивается в `:where()`,
// который отбирает ровно то же самое и весит ноль. Остаётся вес последнего
// шага — то есть ровно того, о чём автор написал ключ.
//
//   .Island > div > section > time      →  (0,1,3)
//   :where(.Island > div > section) > time  →  (0,0,1)
//
// Варианты при этом продолжают бить базовое правило: вес последнего шага
// сохраняется, и `> section.active` тяжелее, чем `> section`. А порядок
// этажей держится на @layer, который сильнее любой специфичности.

import { splitSteps, joinSteps } from './nest-css.ts'
import type { Rule } from './compile-css.ts'

/** Обнулить вес предков одного селектора. */
export const flattenSelector = (selector: string): string => {
  const steps = splitSteps(selector)
  // один шаг — предков нет, обнулять нечего
  if (steps.length < 2) return selector
  const last = steps[steps.length - 1]
  const ancestors = joinSteps(steps.slice(0, -1))
  const combinator =
    last.combinator === ' ' || last.combinator === ''
      ? ' '
      : ` ${last.combinator} `
  return `:where(${ancestors})${combinator}${last.text}`
}

/** То же для всех правил этажа. Блоки (@keyframes, @property) не трогаем. */
export const flattenSpecificity = (rules: Rule[]): Rule[] =>
  rules.map((rule) =>
    rule.kind === 'style'
      ? { ...rule, selectors: rule.selectors.map(flattenSelector) }
      : rule
  )
