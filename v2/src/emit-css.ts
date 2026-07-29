// esm-styles v2 — продукт «CSS»: исполнение стилей и сборка по этажам.
// Здесь живёт «среда исполнения стилей»: $-справочники становятся
// глобалами ДО импорта модулей стилей — поэтому в них нет импортов.
// Этажи — декларативные группы пар (NOTATION.md): каждый этаж → свой
// CSS-файл в @layer, плюс главный файл с порядком слоёв.

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import nodeModule from 'node:module'
import esbuild from 'esbuild'
import ts from 'typescript'
import type { FloorConfig } from './types.ts'
import type { Project } from './pipeline.ts'
import { writeIfChanged } from './write.ts'
import {
  compileComponent,
  compileGlobal,
  printRules,
  type Rule,
} from './compile-css.ts'
import { flattenSpecificity } from './flat-specificity.ts'
import { mergeTwins } from './merge-twins.ts'

export type CssOptions = {
  /** выносить общие префиксы соседних правил во вложенность (по умолчанию
   *  да). Выключается ради браузеров старше Baseline 2023 — выхлоп при этом
   *  тот же, теряется только экономия */
  nest?: boolean
  /** вес правила равен весу его последнего шага: цепочка предков уходит
   *  в `:where()`. Отбор тот же, меняется только специфичность */
  flatSpecificity?: boolean
  /** база для outputPath этажей */
  appRoot: string
  stylesDir: string
  cssDir: string
  mainCssFile: string
  media: Record<string, string>
  floors: FloorConfig[]
  /** какие этажи входят в главный CSS; по умолчанию — без outputPath */
  importFloors?: string[]
  /** содержимое tokens.css (генератор коллекций) — первый слой каскада */
  tokensCss?: string
}

export type CssResult = {
  files: string[]
  changed: boolean
}

/**
 * Импорт мимо ESM-кэша.
 *
 * Метка — общая на весь прогон, а не mtime самого файла, и вот почему:
 * стиль импортирует фрагменты (index.styles.ts ← dial.styles.ts), а правка
 * фрагмента не меняет mtime импортёра. С поштучной меткой Node отдавал бы
 * импортёра из кэша вместе со старым фрагментом — правка не доезжала бы
 * до CSS до перезапуска watcher'а.
 *
 * Общая метка = максимальный mtime по всем .ts в папке стилей. Пока ничего
 * не менялось, она та же — модули берутся из кэша и лишний раз не
 * исполняются; изменилось что угодно — перечитывается всё. Реестр модулей
 * растёт по числу правок, а не по числу прогонов.
 */
const stampOf = (stylesDir: string): number => {
  let latest = 0
  const files = fs.readdirSync(stylesDir, { recursive: true }) as string[]
  for (const rel of files) {
    if (!rel.endsWith('.ts') || rel.includes('node_modules')) continue
    latest = Math.max(latest, fs.statSync(path.join(stylesDir, rel)).mtimeMs)
  }
  return latest
}

// Метку видит и хук резолвера: '?v=' на входном модуле сам по себе
// не помогает, потому что его статические импорты резолвятся по обычному
// пути и остаются в кэше. Хук дописывает метку каждому модулю приложения,
// поэтому перечитывается весь граф, а не только точка входа.
let currentStamp = 0
let hooksRegistered = false

type Resolved = { url: string }
type ResolveHook = (
  specifier: string,
  context: unknown,
  next: (s: string, c: unknown) => Resolved
) => Resolved

const registerCacheBusting = (appRoot: string): void => {
  if (hooksRegistered) return
  hooksRegistered = true
  // registerHooks — Node 22.15+/23.5+; типы в @types/node могут отставать
  const register = (
    nodeModule as unknown as {
      registerHooks?: (hooks: { resolve: ResolveHook }) => void
    }
  ).registerHooks
  if (!register) return
  const root = pathToFileURL(appRoot).href
  register({
    resolve(specifier, context, next) {
      const resolved = next(specifier, context)
      if (
        resolved.url.startsWith(root) &&
        !resolved.url.includes('/node_modules/') &&
        !resolved.url.includes('?')
      ) {
        return { ...resolved, url: `${resolved.url}?v=${currentStamp}` }
      }
      return resolved
    },
  })
}

const freshImport = async (
  abs: string,
  stamp: number
): Promise<Record<string, unknown>> =>
  import(`${pathToFileURL(abs).href}?v=${stamp}`)

/** Роль экспорта по подписи satisfies: компонент (StyleOf<Markup.X>),
 *  глобальные стили (GlobalStyle) или фрагмент — фрагменты вклеиваются
 *  в компоненты по ссылке и сами по себе не эмитятся. */
type ExportRole =
  | { kind: 'component'; markup: string }
  | { kind: 'global' }
  | { kind: 'fragment' }

export const classifyExports = (abs: string, text: string): Map<string, ExportRole> => {
  const sf = ts.createSourceFile(abs, text, ts.ScriptTarget.Latest, true)
  const roles = new Map<string, ExportRole>()
  sf.forEachChild((st) => {
    if (!ts.isVariableStatement(st)) return
    for (const d of st.declarationList.declarations) {
      if (!ts.isIdentifier(d.name) || !d.initializer) continue
      let role: ExportRole = { kind: 'fragment' }
      if (ts.isSatisfiesExpression(d.initializer)) {
        const typeText = d.initializer.type.getText()
        const markup = typeText.match(/^StyleOf<\s*Markup\.(\w+)\s*>$/)
        if (markup) role = { kind: 'component', markup: markup[1] }
        else if (typeText === 'GlobalStyle') role = { kind: 'global' }
      }
      roles.set(d.name.text, role)
    }
  })
  return roles
}

/**
 * Отбор файлов этажа. Без масок — префикс (как было): 'island/' берёт всё
 * поддерево. С масками точнее, и это нужно, когда этажи вложены друг в друга:
 * 'island/*' — только свой уровень, 'island/desktop/**' — поддерево.
 */
export const matchesInclude = (file: string, include: string): boolean => {
  if (!include) return true
  if (!include.includes('*')) {
    return file === include || file.startsWith(include)
  }
  const pattern = include
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\u0000/g, '.*')
  return new RegExp(`^${pattern}$`).test(file)
}

export const emitCss = async (
  project: Project,
  opts: CssOptions
): Promise<CssResult> => {
  // Метка кэша — одна на прогон: правка фрагмента должна доехать
  // до импортирующего его стиля (см. freshImport)
  const stamp = stampOf(opts.stylesDir)
  currentStamp = stamp
  registerCacheBusting(opts.appRoot)

  // 1. Среда исполнения: $-справочники → глобалы
  for (const file of fs.readdirSync(opts.stylesDir)) {
    if (!file.startsWith('$') || !file.endsWith('.ts')) continue
    const mod = await freshImport(path.join(opts.stylesDir, file), stamp)
    ;(globalThis as Record<string, unknown>)[path.basename(file, '.ts')] =
      mod.default
  }

  const skeletons = new Map(project.styled.map((c) => [c.name, c]))
  const styleFiles = (
    fs.readdirSync(opts.stylesDir, { recursive: true }) as string[]
  )
    .filter((f) => f.endsWith('.styles.ts'))
    .filter((f) => !f.includes('node_modules'))
    .sort()

  fs.mkdirSync(opts.cssDir, { recursive: true })
  const files: string[] = []
  let changed = false
  const layerNames: string[] = []
  /** этаж → имя файла рядом с главным (только такие в него импортируются) */
  const mainImports = new Map<string, string>()

  // 2. Токены — первый слой каскада
  if (opts.tokensCss) {
    const css =
      `/* Сгенерировано esm-styles v2, слой «tokens» — не редактировать */\n\n` +
      `@layer tokens {\n${opts.tokensCss.trimEnd().replace(/^(?!$)/gm, '  ')}\n}\n`
    const file = path.join(opts.cssDir, 'tokens.css')
    changed = writeIfChanged(file, css) || changed
    files.push(file)
    layerNames.push('tokens')
    mainImports.set('tokens', 'tokens.css')
  }

  // 3. Этажи
  // По умолчанию в главный файл входит этаж, чья копия лежит рядом с ним;
  // выпущенный только «наружу» (public) подключает приложение само.
  const landsNextToMain = (f: FloorConfig): boolean =>
    (f.outputs ?? [{ path: f.outputPath }]).some((o) => !o.path)
  const imported = new Set(
    opts.importFloors ?? opts.floors.filter(landsNextToMain).map((f) => f.name)
  )
  for (const floor of opts.floors) {
    const members = styleFiles.filter((f) => matchesInclude(f, floor.include))
    const rules: Rule[] = []
    for (const rel of members) {
      const abs = path.join(opts.stylesDir, rel)
      const mod = await freshImport(abs, stamp)
      const roles = classifyExports(abs, fs.readFileSync(abs, 'utf8'))
      for (const [exportName, style] of Object.entries(mod)) {
        if (typeof style !== 'object' || style === null) continue
        const role = roles.get(exportName) ?? { kind: 'fragment' }
        if (role.kind === 'fragment') continue
        if (role.kind === 'component') {
          const skeleton = skeletons.get(role.markup)
          if (!skeleton) continue // несуществующий Markup.X — красное у tsc
          compileComponent(
            role.markup,
            style as Record<string, unknown>,
            skeleton.root,
            opts.media,
            rules,
            skeleton.rootTagKnown
          )
        } else {
          compileGlobal(style as Record<string, unknown>, opts.media, rules)
        }
      }
    }
    // близнецы склеиваются до всего остального: список селекторов у одного
    // правила вложенность потом разберёт как обычное правило
    const merged = mergeTwins(rules)
    const body = printRules(
      opts.flatSpecificity ? flattenSpecificity(merged) : merged,
      opts.nest ?? true
    ).trimEnd()
    const source =
      `/* Сгенерировано esm-styles v2, этаж «${floor.name}» — не редактировать */\n\n` +
      `@layer ${floor.name} {\n${body.replace(/^(?!$)/gm, '  ')}\n}\n`

    // Точек выпуска может быть несколько: тот же этаж кладётся и сжатым
    // в public, и читаемым в src. Куда подключать — забота приложения.
    const outputs = floor.outputs ?? [
      { path: floor.outputPath, minify: floor.minify },
    ]
    for (const out of outputs) {
      const css = out.minify
        ? (await esbuild.transform(source, { loader: 'css', minify: true })).code
        : source
      const dir = out.path ? path.resolve(opts.appRoot, out.path) : opts.cssDir
      const file = path.join(dir, out.fileName ?? `${floor.name}.css`)
      changed = writeIfChanged(file, css) || changed
      files.push(file)
      // в главный файл попадает та копия, что лежит рядом с ним
      if (imported.has(floor.name) && dir === opts.cssDir) {
        mainImports.set(floor.name, path.basename(file))
      }
    }
    // порядок слоёв объявляем для ВСЕХ этажей, включая доставляемые отдельно:
    // иначе слой из <link> встанет в каскад по порядку загрузки, а не по
    // задуманному месту — приоритет @layer задаёт первое объявление
    layerNames.push(floor.name)
  }

  // 4. Главный файл: порядок слоёв целиком + импорты тех, что лежат рядом
  const main =
    `/* Сгенерировано esm-styles v2 — не редактировать.\n` +
    `   Порядок слоёв объявлен для всех этажей: те, что доставляются\n` +
    `   отдельными файлами, должны получить своё место в каскаде здесь. */\n\n` +
    `@layer ${layerNames.join(', ')};\n\n` +
    layerNames
      .filter((name) => mainImports.has(name))
      .map((name) => `@import url('./${mainImports.get(name)}');`)
      .join('\n') +
    '\n'
  const mainFile = path.join(opts.cssDir, opts.mainCssFile)
  changed = writeIfChanged(mainFile, main) || changed
  files.push(mainFile)

  return { files, changed }
}
