// esm-styles v2 — продукт «CSS»: исполнение стилей и сборка по этажам.
// Здесь живёт «среда исполнения стилей»: $-справочники становятся
// глобалами ДО импорта модулей стилей — поэтому в них нет импортов.
// Этажи — декларативные группы пар (NOTATION.md): каждый этаж → свой
// CSS-файл в @layer, плюс главный файл с порядком слоёв.

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import esbuild from 'esbuild'
import ts from 'typescript'
import type { FloorConfig } from './types.ts'
import type { Project } from './pipeline.ts'
import {
  compileComponent,
  compileGlobal,
  printRules,
  type Rule,
} from './compile-css.ts'

export type CssOptions = {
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

/** import с учётом mtime: правка файла инвалидирует ESM-кэш. */
const freshImport = async (abs: string): Promise<Record<string, unknown>> => {
  const { mtimeMs } = fs.statSync(abs)
  return import(`${pathToFileURL(abs).href}?v=${mtimeMs}`)
}

/** Роль экспорта по подписи satisfies: компонент (StyleOf<Markup.X>),
 *  глобальные стили (GlobalStyle) или фрагмент — фрагменты вклеиваются
 *  в компоненты по ссылке и сами по себе не эмитятся. */
type ExportRole =
  | { kind: 'component'; markup: string }
  | { kind: 'global' }
  | { kind: 'fragment' }

const classifyExports = (abs: string, text: string): Map<string, ExportRole> => {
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

const writeIfChanged = (file: string, content: string): boolean => {
  const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  if (previous === content) return false
  fs.writeFileSync(file, content)
  return true
}

export const emitCss = async (
  project: Project,
  opts: CssOptions
): Promise<CssResult> => {
  // 1. Среда исполнения: $-справочники → глобалы
  for (const file of fs.readdirSync(opts.stylesDir)) {
    if (!file.startsWith('$') || !file.endsWith('.ts')) continue
    const mod = await freshImport(path.join(opts.stylesDir, file))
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

  // 2. Токены — первый слой каскада
  if (opts.tokensCss) {
    const css =
      `/* Сгенерировано esm-styles v2, слой «tokens» — не редактировать */\n\n` +
      `@layer tokens {\n${opts.tokensCss.trimEnd().replace(/^(?!$)/gm, '  ')}\n}\n`
    const file = path.join(opts.cssDir, 'tokens.css')
    changed = writeIfChanged(file, css) || changed
    files.push(file)
    layerNames.push('tokens')
  }

  // 3. Этажи
  const imported = new Set(
    opts.importFloors ??
      opts.floors.filter((f) => !f.outputPath).map((f) => f.name)
  )
  for (const floor of opts.floors) {
    const members = styleFiles.filter(
      (f) => f === floor.include || f.startsWith(floor.include)
    )
    const rules: Rule[] = []
    for (const rel of members) {
      const abs = path.join(opts.stylesDir, rel)
      const mod = await freshImport(abs)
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
    const body = printRules(rules).trimEnd()
    let css =
      `/* Сгенерировано esm-styles v2, этаж «${floor.name}» — не редактировать */\n\n` +
      `@layer ${floor.name} {\n${body.replace(/^(?!$)/gm, '  ')}\n}\n`
    if (floor.minify) {
      css = (await esbuild.transform(css, { loader: 'css', minify: true }))
        .code
    }
    const dir = floor.outputPath
      ? path.resolve(opts.appRoot, floor.outputPath)
      : opts.cssDir
    fs.mkdirSync(dir, { recursive: true })
    const file = path.join(dir, `${floor.name}.css`)
    changed = writeIfChanged(file, css) || changed
    files.push(file)
    if (imported.has(floor.name)) layerNames.push(floor.name)
  }

  // 4. Главный файл: порядок слоёв + импорты (только importFloors)
  const main =
    `/* Сгенерировано esm-styles v2 — не редактировать */\n\n` +
    `@layer ${layerNames.join(', ')};\n\n` +
    layerNames.map((name) => `@import url('./${name}.css');`).join('\n') +
    '\n'
  const mainFile = path.join(opts.cssDir, opts.mainCssFile)
  changed = writeIfChanged(mainFile, main) || changed
  files.push(mainFile)

  return { files, changed }
}
