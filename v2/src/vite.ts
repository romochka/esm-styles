// esm-styles v2 — плагин Vite.
//
// Делает две вещи, которые иначе приходится делать руками в каждом проекте:
//
//   1. Держит компилятор внутри dev-сервера. Не нужен второй процесс
//      с `esm-styles watch`, и CSS заведомо готов раньше, чем Vite начнёт
//      отдавать страницу.
//   2. Перезагружает страницу, когда CSS изменился. Device-этажи уходят
//      в `public`, а public Vite для HMR не смотрит — это ровно та дыра,
//      которую в проектах затыкали самописным плагином.
//
// Типы Vite намеренно не импортируются: тащить vite в зависимости
// компилятора незачем, а нужная нам часть — три поля. Возвращаемый объект
// структурно совместим с `Plugin`, так что в `plugins: []` он ложится
// без приведения типов.

import path from 'node:path'
import { watchProject, type Watcher } from './watch.ts'
import { formatWarnings, type Warning } from './lint-core.ts'
import { loadConfig } from './config.ts'
import { buildOnce } from './run.ts'

type Logger = {
  info: (message: string, options?: { timestamp?: boolean }) => void
  warn: (message: string, options?: { timestamp?: boolean }) => void
}

type Server = {
  ws: { send: (payload: { type: 'full-reload' }) => void }
  config: { logger: Logger }
  httpServer: { once: (event: 'close', handler: () => void) => void } | null
}

export type EsmStylesViteOptions = {
  /** путь к esm-styles.config.ts; по умолчанию ищется от корня проекта */
  config?: string
  /** перезагружать страницу при изменении CSS (по умолчанию да) */
  reload?: boolean
  /** собирать стили и при production-сборке (по умолчанию да) */
  build?: boolean
}

/**
 * Первая сборка — одна на процесс, а не одна на экземпляр плагина.
 *
 * Флага в замыкании не хватило: Vite перечитывает vite.config для второго
 * окружения (у React Router их два — клиентское и серверное), и `esmStyles()`
 * зовётся заново, с новым замыканием. Поэтому обещание живёт на globalThis
 * под общим символом — переживает и повторный импорт конфига, и вторую копию
 * самого пакета в дереве зависимостей.
 */
const BUILDS = Symbol.for('esm-styles.initial-builds')
type BuildStore = { [BUILDS]?: Map<string, Promise<void>> }

const buildOnceEver = (key: string, build: () => Promise<void>): Promise<void> => {
  const store = globalThis as BuildStore
  const started = (store[BUILDS] ??= new Map())
  const running = started.get(key)
  if (running) return running
  const promise = build()
  started.set(key, promise)
  return promise
}

export const esmStyles = (options: EsmStylesViteOptions = {}) => {
  let watcher: Watcher | undefined
  let logger: Logger | undefined

  const say = (message: string): void => {
    if (logger) logger.info(`[esm-styles] ${message}`, { timestamp: true })
    else console.log(`[esm-styles] ${message}`)
  }

  // Диагностику печатаем как есть, без префикса: она многострочная,
  // и префикс на первой строке даёт пустую строку с меткой времени.
  const report = (warnings: Warning[]): void => {
    if (!warnings.length) return
    const text = formatWarnings(warnings)
    if (logger && warnings.some((w) => w.severity === 'error')) {
      logger.warn(text)
    } else if (logger) {
      logger.info(text)
    } else {
      console.log(text)
    }
  }

  return {
    name: 'esm-styles',

    // Первая сборка — как можно раньше, до middleware. Vite составляет
    // список файлов public при подъёме сервера, и этаж, записанный туда
    // позже, до перезагрузки не отдаётся (проверено: 200, но с index.html).
    // Здесь же лечится и production-сборка: страница импортирует CSS,
    // которого иначе ещё нет.
    configResolved: async (): Promise<void> => {
      if (options.build === false) return
      const config = await loadConfig(options.config)
      await buildOnceEver(config.configFile, async () => {
        const result = await buildOnce(config)
        say(result.summary)
        report(result.warnings)
      })
    },

    configureServer: async (server: Server): Promise<void> => {
      logger = server.config.logger
      watcher = await watchProject({
        configPath: options.config,
        initialBuild: false, // уже собрали в configResolved
        onBuild: ({ reason, summary, warnings, ms, cssChanged }) => {
          say(`${reason} → ${summary}, ${ms}ms`)
          report(warnings)
          // Перезагружаем только когда CSS правда изменился: пересборка
          // случается и от правки разметки, которая CSS не трогает
          if (cssChanged && options.reload !== false && watcher) {
            server.ws.send({ type: 'full-reload' })
            say('перезагрузка страницы (CSS обновился)')
          }
        },
        onError: (error, reason) => {
          const message = error instanceof Error ? error.message : String(error)
          server.config.logger.warn(`[esm-styles] ${reason} → ${message}`, {
            timestamp: true,
          })
        },
      })
      say(`слежу за ${path.relative(process.cwd(), watcher.appRoot) || '.'}`)
      server.httpServer?.once('close', () => watcher?.close())
    },

    closeBundle: (): void => {
      watcher?.close()
      watcher = undefined
    },
  }
}

export default esmStyles
