// esm-styles v2 — разобранное между пересборками.
//
// В терминале ядро собирает проект один раз, и помнить нечего. В редакторе
// и в dev-сервере оно пересобирает его на каждую правку — и раньше каждый раз
// разбирало заново все файлы, хотя правка затрагивала один. Разбор — самое
// дорогое, что тут есть, и самый обильный мусор: tsserver на боевом проекте
// раздувался до гигабайтов не от утечки, а от того, что сборщик не успевал
// за потоком выброшенных деревьев.
//
// Ключ — точный текст файла, а не версия или время: совпал текст — совпал
// и разбор, без оговорок.

import type ts from 'typescript'
import type { ComponentSkeleton } from './skeleton.ts'

export type ParseCache = {
  /** .tsx: скелеты и импорты — простые данные, деревьев разбора не держим */
  markup: Map<
    string,
    {
      text: string
      components: ComponentSkeleton[]
      imports: Map<string, string>
      contexts: string[]
    }
  >
  /** .ts, на которые ссылается разметка: только объявленные в них контексты */
  contexts: Map<string, { text: string; names: string[] }>
  /** .styles.ts и их фрагменты: линтер ходит по самому дереву, его и храним */
  styles: Map<string, { text: string; sf: ts.SourceFile }>
}

export const createParseCache = (): ParseCache => ({
  markup: new Map(),
  contexts: new Map(),
  styles: new Map(),
})

/** Выбросить записи файлов, которых сборка не коснулась: удалённые
 *  и переименованные файлы не должны жить в памяти вечно. */
export const prune = <V>(map: Map<string, V>, touched: Set<string>): void => {
  for (const key of map.keys()) if (!touched.has(key)) map.delete(key)
}
