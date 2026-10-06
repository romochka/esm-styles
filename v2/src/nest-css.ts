// esm-styles v2 — вынос общих префиксов во вложенность.
//
// Единственная оптимизация, которая ничего не знает о разметке и потому
// не требует доказательств: `A > B > x` и `A > B > y` пишутся как
// `A > B { > x {…} > y {…} }`. Множество совпадений то же самое, потому что
// это свойство синтаксиса, а не наш вывод; специфичность та же, потому что
// у вложенного правила `&` равен `:is(родитель)`, а родитель у нас всегда
// один селектор; порядок каскада тот же, потому что группируем только
// СОСЕДНИЕ правила и порядок внутри группы не трогаем.
//
// Сокращать цепочки (`A > B > x` → `A x`) здесь нельзя и не будет: любое
// сокращение расширяет множество совпадений, а доказать, что расширение
// пустое, из одних селекторов невозможно — нужна разметка.

/** Шаг селектора: комбинатор плюс компаунд. У первого шага комбинатора нет. */
export type Step = { combinator: '' | ' ' | '>' | '+' | '~'; text: string }

const isCombinator = (c: string): c is '>' | '+' | '~' =>
  c === '>' || c === '+' || c === '~'

/**
 * Список через запятую — только запятые верхнего уровня. Внутри скобок
 * (`:where(a, b)`, `:not(.x, .y)`) и кавычек запятая — часть селектора:
 * делить по ней вслепую значит порвать селектор на обрывки, к каждому
 * из которых потом приклеится вложенный псевдокласс.
 */
export const splitList = (list: string): string[] => {
  const parts: string[] = []
  let depth = 0
  let quote = ''
  let start = 0
  for (let i = 0; i < list.length; i++) {
    const c = list[i]
    if (quote) {
      if (c === quote && list[i - 1] !== '\\') quote = ''
      continue
    }
    if (c === '"' || c === "'") quote = c
    else if (c === '(' || c === '[') depth++
    else if (c === ')' || c === ']') depth--
    else if (c === ',' && depth === 0) {
      parts.push(list.slice(start, i))
      start = i + 1
    }
  }
  parts.push(list.slice(start))
  return parts.map((p) => p.trim()).filter(Boolean)
}

/**
 * Разбор селектора на шаги. Комбинаторы внутри скобок (`:not(a > b)`,
 * `[title="a>b"]`) не считаются: там своя грамматика, и лезть в неё незачем.
 */
export const splitSteps = (selector: string): Step[] => {
  const steps: Step[] = []
  let depth = 0
  let quote = ''
  let combinator: Step['combinator'] = ''
  let text = ''
  let pendingSpace = false

  const push = (): void => {
    if (text) steps.push({ combinator, text })
    text = ''
  }

  for (let i = 0; i < selector.length; i++) {
    const c = selector[i]
    if (quote) {
      text += c
      if (c === quote && selector[i - 1] !== '\\') quote = ''
      continue
    }
    if (c === '"' || c === "'") {
      quote = c
      text += c
      continue
    }
    if (c === '(' || c === '[') depth++
    if (c === ')' || c === ']') depth--
    if (depth === 0) {
      if (c === ' ' || c === '\t' || c === '\n') {
        if (text) pendingSpace = true
        continue
      }
      if (isCombinator(c)) {
        push()
        combinator = c
        pendingSpace = false
        continue
      }
      if (pendingSpace) {
        push()
        combinator = ' '
        pendingSpace = false
      }
    }
    text += c
  }
  push()
  return steps
}

/** Собрать селектор обратно — обратная операция к splitSteps. */
export const joinSteps = (steps: Step[]): string =>
  steps
    .map((s, i) =>
      i === 0 || s.combinator === ''
        ? s.text
        : s.combinator === ' '
          ? ` ${s.text}`
          : ` ${s.combinator} ${s.text}`
    )
    .join('')

/** Хвост как вложенное правило: относительный селектор при явном
 *  комбинаторе, `&` при потомковом — голый тег после `{` двусмыслен
 *  для старых парсеров, а два байта того не стоят. */
export const relativeSelector = (steps: Step[]): string =>
  steps[0].combinator === ' ' || steps[0].combinator === ''
    ? `& ${joinSteps([{ ...steps[0], combinator: '' }, ...steps.slice(1)])}`
    : `${steps[0].combinator} ${joinSteps([
        { ...steps[0], combinator: '' },
        ...steps.slice(1),
      ])}`

export type StyleRule = { selectors: string[]; decls: string[] }

export type Nested =
  | { kind: 'rule'; selectors: string[]; decls: string[] }
  | { kind: 'group'; prefix: string; children: Nested[] }
  /** объявления самого` родителя: правило, чей селектор и есть префикс */
  | { kind: 'decls'; decls: string[] }

type Item = { steps: Step[][]; decls: string[] }

const keyOf = (step: Step): string => `${step.combinator}\u0000${step.text}`

/** Правило кончилось ровно здесь: его селектор и есть префикс группы,
 *  а значит это объявления самого родителя. */
const endsHere = (item: Item, depth: number): boolean =>
  item.steps.every((s) => s.length === depth)

/** Шаг на глубине d, общий для всех селекторов правила; null — части
 *  разошлись или селектор уже кончился. */
const stepAt = (item: Item, depth: number): Step | null => {
  const found = item.steps.map((s) => (depth < s.length ? s[depth] : null))
  const first = found[0]
  return first && found.every((s) => s && keyOf(s) === keyOf(first))
    ? first
    : null
}

// Считаем в байтах СЖАТОГО вида: пробелы вокруг комбинаторов уберёт
// минификатор, и мерить выгоду по читаемой форме значило бы обманывать себя.
const weigh = (steps: Step[], relative: boolean): number =>
  steps.reduce(
    (n, s, i) =>
      n +
      s.text.length +
      (i > 0 || !relative
        ? s.combinator === '' || s.combinator === ' '
          ? i === 0
            ? 0
            : 1
          : 1
        : // первый шаг вложенного правила: '>' или '& '
          s.combinator === ' ' || s.combinator === ''
          ? 2
          : 1),
    0
  )

const flatCost = (items: Item[]): number =>
  items.reduce(
    (sum, item) => sum + item.steps.reduce((n, s) => n + weigh(s, false), 0),
    0
  )

const nestedCost = (prefix: Step[], items: Item[], depth: number): number =>
  weigh(prefix, false) +
  2 + // фигурные скобки родителя
  items.reduce(
    (sum, item) =>
      sum +
      item.steps.reduce(
        (n, s) => n + (s.length === depth ? 0 : weigh(s.slice(depth), true)),
        0
      ),
    0
  )

const build = (items: Item[], depth: number): Nested[] => {
  const out: Nested[] = []
  let i = 0
  while (i < items.length) {
    if (endsHere(items[i], depth)) {
      out.push({ kind: 'decls', decls: items[i].decls })
      i++
      continue
    }
    const key = stepAt(items[i], depth)
    if (key === null) {
      out.push(rule(items[i], depth))
      i++
      continue
    }
    // Объявления самого родителя могут стоять только В НАЧАЛЕ группы:
    // после вложенного правила они уже не выражаются вложенностью честно
    // (минификаторы поднимают их наверх, и порядок правил перестаёт быть
    // прежним). Поэтому такое правило обрывает группу и начинает новую.
    let deeper = !endsHere(items[i], depth + 1)
    let j = i + 1
    while (j < items.length) {
      const next = stepAt(items[j], depth)
      if (!next || keyOf(next) !== keyOf(key)) break
      if (endsHere(items[j], depth + 1)) {
        if (deeper) break
      } else {
        deeper = true
      }
      j++
    }
    // группа из одних объявлений родителя смысла не имеет: это просто
    // несколько правил с одинаковым селектором
    const hasChildren = items
      .slice(i, j)
      .some((item) => !endsHere(item, depth + 1))
    const run = items.slice(i, j)
    // Одно правило группировать не в чем; и вообще группируем, только если
    // это выгодно по байтам — считаем обе формы, а не гадаем
    const prefix = depth === 0 ? key.text : relativeSelector([key])
    if (
      run.length < 2 ||
      !hasChildren ||
      flatCost(run) <= nestedCost([key], run, depth + 1)
    ) {
      for (const item of run) out.push(rule(item, depth))
      i = j
      continue
    }
    const children = build(run, depth + 1)
    // группа с единственной группой внутри — это один префикс, разбитый
    // надвое: склеиваем обратно, так короче и читается лучше
    if (children.length === 1 && children[0].kind === 'group') {
      const inner = children[0]
      out.push({
        kind: 'group',
        prefix: joinPrefixes(prefix, inner.prefix),
        children: inner.children,
      })
    } else {
      out.push({ kind: 'group', prefix, children })
    }
    i = j
  }
  return out
}

/** Склейка вложенного префикса в родительский: `&` внутреннего исчезает. */
const joinPrefixes = (outer: string, inner: string): string =>
  inner.startsWith('& ')
    ? `${outer} ${inner.slice(2)}`
    : `${outer} ${inner}`

const rule = (item: Item, depth: number): Nested => ({
  kind: 'rule',
  selectors: item.steps.map((s) =>
    depth === 0 ? joinSteps(s) : relativeSelector(s.slice(depth))
  ),
  decls: item.decls,
})

/**
 * Группировка соседних правил по общему префиксу. Порядок правил
 * сохраняется полностью — иначе поехал бы каскад.
 */
export const nestRules = (rules: StyleRule[]): Nested[] =>
  build(
    rules.map((r) => ({ steps: r.selectors.map(splitSteps), decls: r.decls })),
    0
  )

/** Печать дерева. Обратная операция — раскрытие вложенности браузером. */
export const printNested = (nodes: Nested[], pad: string): string[] => {
  const out: string[] = []
  for (const node of nodes) {
    if (node.kind === 'decls') {
      for (const decl of node.decls) out.push(`${pad}${decl}`)
      out.push('')
      continue
    }
    if (node.kind === 'rule') {
      out.push(`${pad}${node.selectors.join(', ')} {`)
      for (const decl of node.decls) out.push(`${pad}  ${decl}`)
      out.push(`${pad}}`)
      out.push('')
      continue
    }
    out.push(`${pad}${node.prefix} {`)
    out.push(...printNested(node.children, `${pad}  `))
    if (out[out.length - 1] === '') out.pop()
    out.push(`${pad}}`)
    out.push('')
  }
  return out
}
