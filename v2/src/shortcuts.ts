// esm-styles v2 — шорткаты: '@ключ' → где правило действует.
//
// Шорткат — это ИЛИ ветвей, а ветвь — И at-правила и селектора-предка:
// ровно та же форма, что у активации режима коллекции. Строка из конфига —
// частный случай из одной ветви: '@…' — at-правило, иначе — предок.
//
// Тема — случай, когда одной ветви мало. Коллекция с colorScheme включается
// двумя путями: вручную (класс режима на :root) и сама, по системной
// настройке, когда ни один режим не выбран. Поэтому '@dark'/'@light' выводятся
// из коллекции, а не пишутся строкой:
//
//   '@dark' → :root.dark X
//             @media (prefers-color-scheme: dark) { :root:not(.light) X }
//
// Обе ветви весят одинаково — :root плюс класс, — так что правило под
// шорткатом ведёт себя одинаково в ручной теме и в автоматической.

import fs from 'node:fs'
import path from 'node:path'
import type { Collection } from './types.ts'
import type { Warning } from './lint-core.ts'

/** Одна ветвь: at-правило (целиком, с '@') и/или селектор-предок. */
export type ShortcutBranch = { at?: string; ancestor?: string }

export type Shortcuts = Record<string, ShortcutBranch[]>

/** Строка конфига → одна ветвь. */
export const branchOf = (value: string): ShortcutBranch =>
  value.startsWith('@') ? { at: value } : { ancestor: value }

type Scheme = 'light' | 'dark'

/** Схема режима: light/dark по имени, остальные — по тому, от кого
 *  наследуют (twilight: { inherits: 'dark' } — тёмная). Та же логика, что
 *  в loadCollections, но без токенов: шорткаты нужны и там, где их нет. */
const schemes = (col: Collection): Map<string, Scheme> => {
  const names = Object.keys(col.modes)
  const result = new Map<string, Scheme>()
  for (const [i, name] of names.entries()) {
    if (name === 'light' || name === 'dark') {
      result.set(name, name)
      continue
    }
    const parent = i === 0 ? undefined : (col.modes[name].inherits ?? names[i - 1])
    result.set(name, (parent && result.get(parent)) || 'light')
  }
  return result
}

const activationsOf = (mode: Collection['modes'][string]) =>
  mode.on ?? (mode.media || mode.selector ? [{ media: mode.media, selector: mode.selector }] : [])

/** '@light' и '@dark' для коллекции с colorScheme. */
export const themeShortcuts = (col: Collection): Shortcuts => {
  const scheme = schemes(col)
  const forced = (s: Scheme) =>
    Object.entries(col.modes).filter(([name]) => scheme.get(name) === s)
  const result: Shortcuts = {}
  for (const s of ['light', 'dark'] as const) {
    const branches: ShortcutBranch[] = []
    // вручную: активации режимов этой схемы — там же, где их включает tokens.css
    for (const [, mode] of forced(s)) {
      for (const a of activationsOf(mode)) {
        branches.push({
          at: a.media ? `@media ${a.media}` : undefined,
          ancestor: `:root${a.selector ?? ''}`,
        })
      }
    }
    // сама: система просит эту схему, и вручную не выбрана противоположная.
    // Исключаем только чисто селекторные активации — активацию с media
    // через :not() не выразить
    const opposite = forced(s === 'light' ? 'dark' : 'light')
      .flatMap(([, mode]) => activationsOf(mode))
      .filter((a) => a.selector && !a.media)
      .map((a) => a.selector!)
    branches.push({
      at: `@media (prefers-color-scheme: ${s})`,
      ancestor: opposite.length ? `:root:not(${opposite.join(', ')})` : undefined,
    })
    result[`@${s}`] = branches
  }
  return result
}

/**
 * Шорткаты проекта: выведенные из коллекций плюс написанные в конфиге.
 * Написанное руками побеждает — это решение автора, — но о том, что оно
 * заслонило выведенное, стоит сказать: '@dark': '.dark' выглядит правильно
 * и молча теряет системную тему.
 */
export const resolveShortcuts = (
  written: Record<string, string>,
  collections: { [name: string]: Collection }
): { shortcuts: Shortcuts; shadowed: { key: string; collection: string }[] } => {
  const shortcuts: Shortcuts = {}
  const derivedFrom = new Map<string, string>()
  for (const [name, col] of Object.entries(collections)) {
    if (!col.colorScheme) continue
    for (const [key, branches] of Object.entries(themeShortcuts(col))) {
      if (derivedFrom.has(key)) continue // две colorScheme-коллекции — берём первую
      shortcuts[key] = branches
      derivedFrom.set(key, name)
    }
  }
  const shadowed: { key: string; collection: string }[] = []
  for (const [key, value] of Object.entries(written)) {
    const from = derivedFrom.get(key)
    if (from) shadowed.push({ key, collection: from })
    shortcuts[key] = [branchOf(value)]
  }
  return { shortcuts, shadowed }
}

/** Жёлтое: шорткат, написанный руками, заслонил выведенный из коллекции. */
export const checkShortcuts = (
  config: { configFile: string; shadowedShortcuts: { key: string; collection: string }[] },
  cwd = process.cwd()
): Warning[] => {
  if (!config.shadowedShortcuts.length) return []
  const source = fs.readFileSync(config.configFile, 'utf8')
  return config.shadowedShortcuts.map(({ key, collection }) => {
    const start = Math.max(0, source.search(new RegExp(`['"]${key}['"]\\s*:`)))
    const before = source.slice(0, start).split('\n')
    return {
      file: path.relative(cwd, config.configFile),
      fileName: config.configFile,
      line: before.length,
      col: before[before.length - 1].length + 1,
      start,
      length: key.length + 2,
      message:
        `the shortcut "${key}" is written by hand and hides the one derived from ` +
        `the colorScheme collection "${collection}", which covers both the theme ` +
        `chosen by hand and the system one — remove it from shortcuts`,
    }
  })
}
