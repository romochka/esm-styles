// esm-styles v2 — загрузка конфига. Все пути в конфиге относительны папке
// самого конфига (как tsconfig/vite); basePath — опциональный префикс
// для случая «конфиг в корне репо, стили глубже».

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type {
  Collection,
  EsmStylesConfig,
  FloorConfig,
  TimestampConfig,
} from './types.ts'
import { resolveShortcuts, type Shortcuts } from './shortcuts.ts'

export const v2Root = path.resolve(import.meta.dirname, '..')

/** import с учётом mtime: правка файла инвалидирует ESM-кэш. */
export const freshImport = async (
  abs: string
): Promise<Record<string, unknown>> => {
  const { mtimeMs } = fs.statSync(abs)
  return import(`${pathToFileURL(abs).href}?v=${mtimeMs}`)
}

export type ResolvedConfig = {
  configFile: string
  appRoot: string
  stylesDir: string
  tokensDir: string
  cssDir: string
  mainCssFile: string
  envFile: string
  typesImport: string
  floors: FloorConfig[]
  importFloors?: string[]
  nestSelectors?: boolean
  flatSpecificity?: boolean
  timestamp?: TimestampConfig
  /** написанные в конфиге плюс выведенные из коллекций ('@dark'/'@light') */
  shortcuts: Shortcuts
  /** написанные руками, заслонившие выведенные из коллекции */
  shadowedShortcuts: { key: string; collection: string }[]
  collections: { [name: string]: Collection }
  renders: Record<string, string>
}

export const loadConfig = async (
  configPath?: string
): Promise<ResolvedConfig> => {
  const configFile = path.resolve(
    configPath ?? path.join(process.cwd(), 'esm-styles.config.ts')
  )
  if (!fs.existsSync(configFile)) {
    throw new Error(
      `config not found: ${configFile}\n` +
        `hint: esm-styles <command> [path/to/esm-styles.config.ts]`
    )
  }
  const raw = (await freshImport(configFile)).default as EsmStylesConfig
  const base = path.resolve(path.dirname(configFile), raw.basePath ?? '.')
  const stylesDir = path.resolve(base, raw.stylesPath ?? './styles')
  const collections = raw.collections ?? {}
  const { shortcuts, shadowed } = resolveShortcuts(raw.shortcuts ?? {}, collections)
  return {
    configFile,
    appRoot: base,
    stylesDir,
    tokensDir: path.resolve(base, raw.tokensPath ?? './tokens'),
    cssDir: path.resolve(base, raw.outputPath ?? './css'),
    mainCssFile: raw.mainCssFile ?? 'styles.css',
    envFile: path.join(stylesDir, 'esm-styles-env.ts'),
    typesImport: raw.typesImport ?? 'esm-styles',
    floors: raw.floors ?? [],
    importFloors: raw.importFloors,
    nestSelectors: raw.nestSelectors,
    flatSpecificity: raw.flatSpecificity,
    timestamp: raw.timestamp,
    shortcuts,
    shadowedShortcuts: shadowed,
    collections,
    renders: raw.renders ?? {},
  }
}
