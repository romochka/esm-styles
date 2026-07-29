// esm-styles v2 — имена CSS-свойств (camelCase), извлечённые из csstype.
// Нужны, чтобы класс-тёзка свойства (content, filter, scale, outline…)
// эмитился и мигрировал в квотированной форме '.content' — голый ключ
// конфликтовал бы с унаследованным свойством в типах.

import fs from 'node:fs'
import { createRequire } from 'node:module'

export const cssPropertyNames: ReadonlySet<string> = (() => {
  const names = new Set<string>()
  try {
    const file = createRequire(import.meta.url).resolve('csstype/index.d.ts')
    const text = fs.readFileSync(file, 'utf8')
    // члены интерфейсов Properties*; лишние совпадения безвредны —
    // класс просто получит квотированную форму
    for (const m of text.matchAll(/^\s+"?([a-z][A-Za-z0-9]*)"?\?:/gm)) {
      names.add(m[1])
    }
  } catch {
    // без csstype рядом — пустой набор; типы поймают коллизию сами
  }
  return names
})()

export const htmlTags: ReadonlySet<string> = new Set(
  ('a abbr address area article aside audio b base bdi bdo blockquote body br button canvas caption cite code col ' +
    'colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form ' +
    'h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label legend li link main map mark ' +
    'menu meta meter nav noscript object ol optgroup option output p picture pre progress q rp rt ruby s samp ' +
    'script search section select slot small source span strong style sub summary sup table tbody td template ' +
    'textarea tfoot th thead time title tr track u ul var video wbr svg circle ellipse line path polygon polyline ' +
    'rect text g defs use').split(' ')
)

/** Читается ли замкнутый мир CSS-свойств. Пустой набор — не «свойств нет»,
 *  а «csstype не нашёлся»: утверждать по нему что-либо нельзя. Молчаливая
 *  пустота однажды уже дала 127 красных на ровном месте. */
export const cssPropertiesKnown = cssPropertyNames.size > 0

/** Ключ класса для эмиссии/миграции: тёзки CSS-свойств и тегов —
 *  в кавычках с точкой ('.content', '.header'), иначе голый. */
export const classKey = (cls: string): string =>
  cssPropertyNames.has(cls) || htmlTags.has(cls) ? `'.${cls}'` : cls
