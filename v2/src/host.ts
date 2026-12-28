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

// --- запись и переигрывание чтений -------------------------------------------
// Картина, которую строит ядро (скелеты, диагностика), — чистая функция того,
// что оно прочитало через хост. Значит, чтобы узнать, устарела ли картина,
// не нужны ни версии проектов редактора, ни таймеры: достаточно повторить
// те же чтения и сравнить ответы. Совпало всё — картина та же, до байта.

export type HostRead =
  | { kind: 'read'; abs: string; result: string | undefined }
  | { kind: 'list'; dir: string; extensions: string[]; result: string[] }
  | { kind: 'exists'; abs: string; result: boolean }

/** Хост, который пишет в журнал всё, что у него спросили, и что он ответил. */
export const recordingHost = (
  host: SourceHost
): { host: SourceHost; log: HostRead[] } => {
  const log: HostRead[] = []
  return {
    log,
    host: {
      readFile: (abs) => {
        const result = host.readFile(abs)
        log.push({ kind: 'read', abs, result })
        return result
      },
      listFiles: (dir, extensions) => {
        const result = host.listFiles(dir, extensions)
        log.push({ kind: 'list', dir, extensions, result })
        return result
      },
      fileExists: (abs) => {
        const result = host.fileExists(abs)
        log.push({ kind: 'exists', abs, result })
        return result
      },
    },
  }
}

/** Ответит ли хост сейчас на те же вопросы то же самое. */
export const sameAnswers = (host: SourceHost, log: HostRead[]): boolean => {
  for (const entry of log) {
    if (entry.kind === 'read') {
      if (host.readFile(entry.abs) !== entry.result) return false
    } else if (entry.kind === 'exists') {
      if (host.fileExists(entry.abs) !== entry.result) return false
    } else {
      const now = host.listFiles(entry.dir, entry.extensions)
      if (now.length !== entry.result.length) return false
      for (let i = 0; i < now.length; i++) {
        if (now[i] !== entry.result[i]) return false
      }
    }
  }
  return true
}
