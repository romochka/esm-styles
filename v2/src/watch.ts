// esm-styles v2 — непрерывный режим.
//
// Один цикл слежения на всех: его зовёт CLI (`esm-styles watch`) и плагин
// Vite. Разница между ними только в том, что делать с результатом —
// печатать в терминал или дёргать перезагрузку страницы, — поэтому сам
// цикл вынесен сюда и о них не знает.
//
// Две вещи, ради которых он вообще нужен отдельно от fs.watch:
//   - собственный выхлоп. Сборщик пишет .ts рядом со стилями (справочники,
//     окружение, метку версии) и разбудил бы себя сам, если бы не помнил,
//     что записал;
//   - дребезг. Правка одного файла в редакторе приходит несколькими
//     событиями, и без задержки сборка идёт по нескольку раз.

import fs from 'node:fs'
import path from 'node:path'
import { loadConfig } from './config.ts'
import { buildOnce, type BuildResult } from './run.ts'

export type WatchEvent = BuildResult & {
  /** что заставило пересобрать: имя файла или 'старт' */
  reason: string
  ms: number
}

export type WatchOptions = {
  /** путь к esm-styles.config.ts; по умолчанию ищется в cwd */
  configPath?: string
  onBuild?: (event: WatchEvent) => void
  onError?: (error: unknown, reason: string) => void
  /** задержка перед пересборкой, мс */
  debounce?: number
  /** собрать сразу при старте (по умолчанию да). Плагин Vite выключает:
   *  он собирает раньше, до того как поднимутся middleware */
  initialBuild?: boolean
}

export type Watcher = {
  /** корень разметки, за которым следим */
  appRoot: string
  close: () => void
}

export const watchProject = async (opts: WatchOptions = {}): Promise<Watcher> => {
  const config = await loadConfig(opts.configPath)
  const appRoot = config.appRoot

  // Всё, что сборщик записал сам: иначе он будит себя своим же выхлопом
  // (метка версии — .ts рядом со стилями, справочники, env).
  const own = new Set<string>()

  const run = async (reason: string): Promise<void> => {
    const started = Date.now()
    try {
      // конфиг перечитываем каждый раз: его тоже могли поправить
      const fresh = await loadConfig(opts.configPath)
      const result = await buildOnce(fresh)
      for (const file of result.outputs) own.add(path.resolve(file))
      opts.onBuild?.({ ...result, reason, ms: Date.now() - started })
    } catch (error) {
      opts.onError?.(error, reason)
    }
  }

  if (opts.initialBuild !== false) await run('старт')

  let timer: ReturnType<typeof setTimeout> | undefined
  const trigger = (reason: string): void => {
    clearTimeout(timer)
    timer = setTimeout(() => void run(reason), opts.debounce ?? 80)
  }

  const watchers: fs.FSWatcher[] = []
  watchers.push(
    fs.watch(appRoot, { recursive: true }, (_event, filename) => {
      if (!filename) return
      if (!filename.endsWith('.tsx') && !filename.endsWith('.ts')) return
      if (filename.includes('node_modules')) return
      // Служебные папки с точкой (.react-router, .next, .vite, .git):
      // там лежит чужой генерённый код, и он меняется сам по себе.
      // React Router, например, переписывает типы маршрутов на старте —
      // и будил бы нас на ровном месте.
      if (filename.split(path.sep).some((part) => part.startsWith('.'))) return
      if (own.has(path.resolve(appRoot, filename))) return // свой выхлоп
      trigger(filename)
    })
  )

  // конфиг может лежать вне appRoot (например, в соседнем пакете)
  if (!config.configFile.startsWith(appRoot + path.sep)) {
    watchers.push(
      fs.watch(path.dirname(config.configFile), (_event, filename) => {
        if (filename === path.basename(config.configFile)) trigger(filename)
      })
    )
  }

  return {
    appRoot,
    close: () => {
      clearTimeout(timer)
      for (const watcher of watchers) watcher.close()
    },
  }
}
