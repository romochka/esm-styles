// esm-styles v2 — плагин языковой службы TypeScript.
//
// Жёлтое из терминала переезжает в редактор: тот же зрячий линтер, только
// читает не диск, а буферы tsserver'а — подчёркивание не ждёт Cmd+S.
// Красное по-прежнему держит сам tsc; мы ничего не отнимаем и ничего
// не переопределяем, только добавляем свои диагностики к чужим.
//
// Подключение — в tsconfig приложения:
//   "plugins": [{ "name": "esm-styles/plugin", "config": "../styles/esm-styles.config.ts" }]
//
// Конфиг мы НЕ исполняем: плагин живёт внутри чужого процесса, и node
// у редактора может не уметь .ts. Но и переписывать конфиг в tsconfig
// второй раз незачем — нужные линтеру поля (basePath, stylesPath, renders)
// читаются из него разбором, как обычный текст. Не прочиталось — работают
// те же поля, заданные прямо в tsconfig.

import path from 'node:path'
import type ts from 'typescript'
import { loadProject } from './pipeline.ts'
import { lintProject, type Warning } from './lint-core.ts'
import type { SourceHost } from './host.ts'

type PluginConfig = {
  /** путь к esm-styles.config.ts относительно tsconfig — источник остальных
   *  полей; заданные явно перевешивают прочитанные */
  config?: string
  /** папка пар и стилей относительно basePath; по умолчанию './styles' */
  stylesPath?: string
  /** корень разметки относительно tsconfig; по умолчанию папка tsconfig */
  basePath?: string
  /** карта библиотечных компонентов с известным DOM-корнем */
  renders?: Record<string, string>
  /** показывать и слабый сигнал покрытия — элементы без правил */
  all?: boolean
}

/** Код диагностики: одно число на весь плагин. Точный смысл — в тексте,
 *  а число нужно, чтобы редактор умел прятать нас целиком. */
const DIAGNOSTIC_CODE = 900001
const SOURCE = 'esm-styles'

const init = ({ typescript: tsMod }: { typescript: typeof ts }) => {
  const create = (info: ts.server.PluginCreateInfo): ts.LanguageService => {
    const log = (message: string) =>
      info.project.projectService.logger.info(`[esm-styles] ${message}`)

    const config = (info.config ?? {}) as PluginConfig
    const projectDir = info.project.getCurrentDirectory()

    // Читаем глазами tsserver'а: открытый в редакторе файл отдаёт свой
    // буфер, закрытый — диск. Иначе жёлтое отстаёт от набора текста.
    const host: SourceHost = {
      readFile: (abs) => {
        const snapshot = info.languageServiceHost.getScriptSnapshot(abs)
        if (snapshot) return snapshot.getText(0, snapshot.getLength())
        return info.languageServiceHost.readFile?.(abs) ?? undefined
      },
      fileExists: (abs) => info.languageServiceHost.fileExists?.(abs) ?? false,
      listFiles: (dir, extensions) => {
        const found =
          info.languageServiceHost.readDirectory?.(
            dir,
            extensions,
            undefined,
            undefined,
            /* depth */ undefined
          ) ?? []
        return found.map((abs) => path.relative(dir, abs))
      },
    }

    // Конфиг esm-styles как текст: default-экспорт — объектный литерал,
    // берём из него то немногое, что нужно линтеру. Разбор, а не исполнение:
    // побочных эффектов у нас быть не должно, мы в чужом процессе.
    const readConfigFile = (file: string): PluginConfig => {
      const text = host.readFile(file)
      if (text === undefined) {
        log(`конфиг не прочитан: ${file}`)
        return {}
      }
      const sf = tsMod.createSourceFile(
        file,
        text,
        tsMod.ScriptTarget.Latest,
        true
      )
      const unwrap = (e: ts.Expression): ts.Expression =>
        tsMod.isSatisfiesExpression(e) ||
        tsMod.isAsExpression(e) ||
        tsMod.isParenthesizedExpression(e)
          ? unwrap(e.expression)
          : e
      let literal: ts.ObjectLiteralExpression | undefined
      sf.forEachChild((st) => {
        if (!tsMod.isExportAssignment(st) || st.isExportEquals) return
        const e = unwrap(st.expression)
        if (tsMod.isObjectLiteralExpression(e)) literal = e
      })
      if (!literal) {
        log(`в конфиге ${file} нет объектного default-экспорта`)
        return {}
      }
      const props = new Map<string, ts.Expression>()
      for (const p of literal.properties) {
        if (!tsMod.isPropertyAssignment(p)) continue
        const name = tsMod.isStringLiteral(p.name)
          ? p.name.text
          : p.name.getText()
        props.set(name, p.initializer)
      }
      const str = (name: string): string | undefined => {
        const e = props.get(name)
        return e && tsMod.isStringLiteralLike(e) ? e.text : undefined
      }
      const renders: Record<string, string> = {}
      const rendersExpr = props.get('renders')
      if (rendersExpr && tsMod.isObjectLiteralExpression(rendersExpr)) {
        for (const p of rendersExpr.properties) {
          if (!tsMod.isPropertyAssignment(p)) continue
          const name = tsMod.isStringLiteral(p.name)
            ? p.name.text
            : p.name.getText()
          if (tsMod.isStringLiteralLike(p.initializer)) {
            renders[name] = p.initializer.text
          }
        }
      }
      return {
        basePath: str('basePath'),
        stylesPath: str('stylesPath'),
        renders: Object.keys(renders).length ? renders : undefined,
      }
    }

    // Пути конфига отсчитываются от папки самого конфига (как в tsconfig),
    // а пути, написанные в tsconfig, — от папки tsconfig.
    const configFile = config.config
      ? path.resolve(projectDir, config.config)
      : undefined
    const fromFile = configFile ? readConfigFile(configFile) : {}
    const configDir = configFile ? path.dirname(configFile) : projectDir
    const appRoot = config.basePath
      ? path.resolve(projectDir, config.basePath)
      : path.resolve(configDir, fromFile.basePath ?? '.')
    const stylesDir = path.resolve(
      appRoot,
      config.stylesPath ?? fromFile.stylesPath ?? './styles'
    )
    const renders = config.renders ?? fromFile.renders ?? {}

    // Пересчитываем на смену версии проекта: tsserver дёргает диагностику
    // по нескольку раз на файл, а картина у нас общая для всего проекта.
    //
    // Версии одного проекта мало: разметка и стили нередко лежат в разных
    // tsconfig'ах (в боевом проекте .tsx — в проекте приложения, .styles.ts —
    // в своём), и правка в чужом проекте нашу версию не двигает. Поэтому
    // ещё и срок годности: пачка запросов подряд обслуживается кэшем,
    // а правка по соседству доезжает через полторы секунды.
    const MAX_AGE = 1500
    let cache:
      | { version: string; at: number; byFile: Map<string, Warning[]> }
      | undefined

    const warningsFor = (fileName: string): Warning[] => {
      const version = info.project.getProjectVersion()
      if (cache?.version !== version || Date.now() - cache.at > MAX_AGE) {
        const started = Date.now()
        const byFile = new Map<string, Warning[]>()
        try {
          const project = loadProject(appRoot, renders, host)
          const warnings = lintProject(project, {
            appRoot,
            stylesDir,
            cwd: appRoot,
            all: config.all,
            host,
          })
          for (const w of warnings) {
            const list = byFile.get(w.fileName)
            if (list) list.push(w)
            else byFile.set(w.fileName, [w])
          }
          log(
            `${project.styled.length} границ, ${warnings.length} жёлтых ` +
              `за ${Date.now() - started} мс`
          )
        } catch (error) {
          // Падать нельзя: сломанный плагин уносит с собой всю языковую
          // службу. Показываем поломку как одну диагностику на текущем файле.
          const message = error instanceof Error ? error.message : String(error)
          log(`сбой: ${message}`)
          byFile.set(fileName, [
            {
              file: fileName,
              fileName,
              line: 1,
              col: 1,
              start: 0,
              length: 0,
              message: `esm-styles: ${message}`,
              severity: 'error',
            },
          ])
        }
        cache = { version, at: Date.now(), byFile }
      }
      return cache.byFile.get(fileName) ?? []
    }

    const toDiagnostic = (
      w: Warning,
      file: ts.SourceFile
    ): ts.Diagnostic => {
      // Наш разбор шёл по своей копии текста: если буфер успел уехать,
      // лучше подчеркнуть начало файла, чем упасть на невалидном span
      const max = file.text.length
      const start = Math.min(w.start, max)
      return {
        file,
        start,
        length: Math.min(w.length, max - start),
        messageText: w.message,
        category:
          w.severity === 'error'
            ? tsMod.DiagnosticCategory.Error
            : tsMod.DiagnosticCategory.Warning,
        code: DIAGNOSTIC_CODE,
        source: SOURCE,
      }
    }

    const proxy = Object.create(null) as ts.LanguageService
    for (const key of Object.keys(info.languageService) as (keyof ts.LanguageService)[]) {
      const original = info.languageService[key]
      if (typeof original !== 'function') continue
      // @ts-expect-error — прокси по ключам: типы каждой пары сходятся,
      // но выразить это по индексу нельзя
      proxy[key] = (...args: unknown[]) => original.apply(info.languageService, args)
    }

    proxy.getSemanticDiagnostics = (fileName) => {
      const prior = info.languageService.getSemanticDiagnostics(fileName)
      const file = info.languageService.getProgram()?.getSourceFile(fileName)
      if (!file) return prior
      const ours = warningsFor(fileName).map((w) => toDiagnostic(w, file))
      return ours.length ? [...prior, ...ours] : prior
    }

    log(`включён: разметка ${appRoot}, стили ${stylesDir}`)
    return proxy
  }

  return { create }
}

export default init
