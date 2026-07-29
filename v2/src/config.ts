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
  shortcuts: Record<string, string>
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
      `конфиг не найден: ${configFile}\n` +
        `подсказка: esm-styles <команда> [путь/к/esm-styles.config.ts]`
    )
  }
  const raw = (await freshImport(configFile)).default as EsmStylesConfig
  const base = path.resolve(path.dirname(configFile), raw.basePath ?? '.')
  const stylesDir = path.resolve(base, raw.stylesPath ?? './styles')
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
    shortcuts: raw.shortcuts ?? {},
    collections: raw.collections ?? {},
    renders: raw.renders ?? {},
  }
}
