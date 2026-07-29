// esm-styles v2 — склейка правил-близнецов.
//
// Два правила с побайтово одинаковым телом — это одно правило со списком
// селекторов. В v1 компилятор собирал такие сразу; здесь то же самое, только
// отдельным проходом, чтобы правило «когда склеивать можно» стояло в одном
// месте и читалось целиком.
//
// А правило такое: склеиваются только СОСЕДНИЕ правила. Перенос через
// чужие правила формально бывает безопасен (если те не трогают тех же
// свойств), но он ломает соседство, на котором стоит вынос общих префиксов,
// и в сумме выходит длиннее — проверено на боевом проекте. Соседей же
// склейка не двигает вовсе: порядок остаётся ровно прежним.

import type { Rule } from './compile-css.ts'

const sameDecls = (a: string[], b: string[]): boolean =>
  a.length === b.length && a.every((decl, i) => decl === b[i])

export const mergeTwins = (rules: Rule[]): Rule[] => {
  const out: Rule[] = []
  for (const rule of rules) {
    const last = out[out.length - 1]
    if (
      rule.kind === 'style' &&
      rule.decls.length &&
      last &&
      last.kind === 'style' &&
      last.at.length === rule.at.length &&
      last.at.every((a, k) => a === rule.at[k]) &&
      sameDecls(last.decls, rule.decls)
    ) {
      const known = new Set(last.selectors)
      out[out.length - 1] = {
        ...last,
        selectors: [
          ...last.selectors,
          ...rule.selectors.filter((s) => !known.has(s)),
        ],
      }
      continue
    }
    out.push(rule)
  }
  return out
}
