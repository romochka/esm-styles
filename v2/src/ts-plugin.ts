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
import { createParseCache, type ParseCache } from './parse-cache.ts'
import {
  lintProject,
  type KeyKind,
  type KeyToken,
  type Warning,
} from './lint-core.ts'
import {
  recordingHost,
  sameAnswers,
  type HostRead,
  type SourceHost,
} from './host.ts'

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
  /** чем красить ключи: вид ключа → тип токена из легенды редактора.
   *  Своих типов завести нельзя, поэтому переиспользуем чужие; какой
   *  окажется читаемее — дело темы, и это настраивается */
  highlight?: Partial<Record<KeyKind, TokenTypeName | false>> | false
}

/**
 * Типы семантических токенов TypeScript в порядке его же перечисления:
 * редактор знает их по номеру, поэтому порядок важнее имён.
 * Своего типа («CSS-свойство», «тег разметки») завести нельзя — легенда
 * закрыта, — так что раскраска выбирается из этих двенадцати.
 */
const TOKEN_TYPES = [
  'class',
  'enum',
  'interface',
  'namespace',
  'typeParameter',
  'type',
  'parameter',
  'variable',
  'enumMember',
  'property',
  'function',
  'member',
] as const
type TokenTypeName = (typeof TOKEN_TYPES)[number]

/**
 * Умолчания подобраны по контрасту в стандартных темах, а не по смыслу
 * названий: property и variable красятся одинаково, class/type/namespace —
 * тоже. Разных цветов в теме по умолчанию четыре, и категорий у нас четыре
 * с половиной:
 *   свойство   — property   (привычный цвет обычного ключа)
 *   тег        — type       (бирюзовый: элемент разметки)
 *   класс      — enumMember (яркий синий: состояние, вариант)
 *   граница    — function   (жёлтый: компонент и есть функция, и это
 *                            единственный ключ, за которым чужая территория)
 *   служебный  — не красим: он в кавычках и уже виден строкой
 */
const DEFAULT_HIGHLIGHT: Record<KeyKind, TokenTypeName | false> = {
  property: 'property',
  tag: 'type',
  class: 'enumMember',
  boundary: 'function',
  special: false,
}

/** Код диагностики: одно число на весь плагин. Точный смысл — в тексте,
 *  а число нужно, чтобы редактор умел прятать нас целиком. */
const DIAGNOSTIC_CODE = 900001
const SOURCE = 'esm-styles'

type Picture = {
  /** чтения, из которых картина собрана: совпадут ответы — совпадёт и она */
  reads: HostRead[]
  byFile: Map<string, Warning[]>
  tokens: Map<string, KeyToken[]>
}

/**
 * Картина общая на процесс. Плагин прописан в каждом tsconfig, где лежат
 * наши файлы, — в боевом проекте это проект приложения и проект стилей,
 * и tsserver держит их в одном процессе. Раньше каждый экземпляр собирал
 * свою картину, хотя файлы у них одни и те же; теперь первый собирает,
 * второй берёт готовое. Ключ — всё, от чего картина зависит.
 */
const shared = new Map<string, { cache: ParseCache; picture?: Picture }>()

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
        log(`config not read: ${file}`)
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
        log(`the config ${file} has no object default export`)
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

    // Устарела ли картина, решаем не по версии проекта и не по таймеру,
    // а переигрыванием чтений прошлой сборки: те же ответы — та же картина.
    // Так ловится всё сразу: правка в соседнем проекте (его версию наш
    // проект не видит), изменение на диске, новый или удалённый файл.
    // А если что-то поменялось, заново разбираются только изменившиеся
    // файлы — остальные берутся из кэша разбора.
    //
    // Раньше тут стоял срок годности 1.5 с, и по его истечении проект
    // разбирался целиком заново, даже если не изменилось ничего. Вместе
    // с двумя экземплярами плагина это давало сотни разборов на правку:
    // утечки не было, но сборщик мусора не успевал, и tsserver раздувался
    // до гигабайтов.
    const key = [appRoot, stylesDir, JSON.stringify(renders), !!config.all].join('\0')
    if (!shared.has(key)) shared.set(key, { cache: createParseCache() })
    const state = shared.get(key)!

    const picture = (fileName: string): Picture => {
      if (state.picture && sameAnswers(host, state.picture.reads)) {
        return state.picture
      }
      const started = Date.now()
      const recording = recordingHost(host)
      const byFile = new Map<string, Warning[]>()
      const tokens = new Map<string, KeyToken[]>()
      try {
        const project = loadProject(appRoot, renders, recording.host, state.cache)
        const warnings = lintProject(project, {
          appRoot,
          stylesDir,
          cwd: appRoot,
          all: config.all,
          host: recording.host,
          parseCache: state.cache,
          onKey: (token) => {
            const list = tokens.get(token.fileName)
            if (list) list.push(token)
            else tokens.set(token.fileName, [token])
          },
        })
        for (const w of warnings) {
          const list = byFile.get(w.fileName)
          if (list) list.push(w)
          else byFile.set(w.fileName, [w])
        }
        log(
          `${project.styled.length} boundaries, ${warnings.length} warnings ` +
            `in ${Date.now() - started} ms`
        )
      } catch (error) {
        // Падать нельзя: сломанный плагин уносит с собой всю языковую
        // службу. Показываем поломку как одну диагностику на текущем файле.
        const message = error instanceof Error ? error.message : String(error)
        log(`failure: ${message}`)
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
      state.picture = { reads: recording.log, byFile, tokens }
      return state.picture
    }

    const warningsFor = (fileName: string): Warning[] =>
      picture(fileName).byFile.get(fileName) ?? []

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

    // --- семантическая подсветка ключей ------------------------------------
    // Скелет уже знает, чем является каждый ключ; редактору это знание
    // отдаётся тем же способом, что и TypeScript отдаёт своё.

    const highlight: Record<KeyKind, TokenTypeName | false> =
      config.highlight === false
        ? { property: false, tag: false, class: false, boundary: false, special: false }
        : { ...DEFAULT_HIGHLIGHT, ...config.highlight }

    /** Формат 2020: (номер типа + 1) << 8 | модификаторы. */
    const encoded = (name: TokenTypeName): number =>
      (TOKEN_TYPES.indexOf(name) + 1) << 8

    proxy.getEncodedSemanticClassifications = (fileName, span, format) => {
      const prior = info.languageService.getEncodedSemanticClassifications(
        fileName,
        span,
        format
      )
      // старый формат отдаёт другие числа — в него не лезем
      if (format !== tsMod.SemanticClassificationFormat.TwentyTwenty) {
        return prior
      }
      const ours: number[] = []
      const taken: [number, number][] = []
      for (const token of picture(fileName).tokens.get(fileName) ?? []) {
        if (token.start < span.start || token.start >= span.start + span.length) {
          continue
        }
        const type = highlight[token.kind]
        if (!type) continue
        ours.push(token.start, token.length, encoded(type))
        taken.push([token.start, token.start + token.length])
      }
      if (!ours.length) return prior
      // TypeScript красит те же ключи как свойства интерфейса; два токена
      // на одном месте редактор разбирать не обязан — свои позиции забираем
      const triples: [number, number, number][] = []
      for (let i = 0; i + 3 <= prior.spans.length; i += 3) {
        const start = prior.spans[i]
        if (taken.some(([from, to]) => start >= from && start < to)) continue
        triples.push([start, prior.spans[i + 1], prior.spans[i + 2]])
      }
      for (let i = 0; i + 3 <= ours.length; i += 3) {
        triples.push([ours[i], ours[i + 1], ours[i + 2]])
      }
      // редактор собирает токены построчно и ждёт их по возрастанию
      triples.sort((a, b) => a[0] - b[0])
      return { spans: triples.flat(), endOfLineState: prior.endOfLineState }
    }

    log(`enabled: markup ${appRoot}, styles ${stylesDir}`)
    return proxy
  }

  return { create }
}

export default init
