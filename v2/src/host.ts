// esm-styles v2 — откуда зрячее ядро берёт исходники.
//
// В терминале это диск. В редакторе — буферы tsserver'а: правка, ещё
// не сохранённая на диск, уже должна давать жёлтое, иначе подчёркивание
// отстаёт от курсора на Cmd+S. Поэтому чтение вынесено в маленький хост,
// а ядро (pipeline, lint) о диске больше не знает.

import fs from 'node:fs'
import path from 'node:path'

export type SourceHost = {
  /** содержимое файла; undefined — нет или нечитаем */
  readFile(abs: string): string | undefined
  /** пути файлов с данными расширениями внутри папки — рекурсивно,
   *  относительно неё. Расширения спрашиваем явно: хост редактора умеет
   *  фильтровать сам и не станет обходить лишнее */
  listFiles(dir: string, extensions: string[]): string[]
  fileExists(abs: string): boolean
}

export const diskHost: SourceHost = {
  readFile: (abs) => {
    try {
      return fs.readFileSync(abs, 'utf8')
    } catch {
      return undefined
    }
  },
  listFiles: (dir, extensions) => {
    try {
      return (fs.readdirSync(dir, { recursive: true }) as string[])
        // readdirSync возвращает разделители платформы; ядро сравнивает эти
        // пути со своими, собранными через path.join, — оставляем как есть
        .map((f) => path.normalize(f))
        .filter((f) => extensions.some((ext) => f.endsWith(ext)))
    } catch {
      return []
    }
  },
  fileExists: (abs) => {
    try {
      return fs.statSync(abs).isFile()
    } catch {
      return false
    }
  },
}
