// esm-styles v2 — один прогон всех продуктов зрячего ядра:
// коллекции ($-справочники + tokens.css) → скелеты → env → CSS → жёлтое.
// Используется CLI (разово) и watcher'ом (на каждое изменение).

import {
  loadCollections,
  emitRefs,
  tokensCss,
  checkCollections,
} from './collections.ts'
import { loadProject } from './pipeline.ts'
import { emitEnv } from './emit-env.ts'
import { emitCss } from './emit-css.ts'
import { lintProject, type Warning } from './lint-core.ts'
import type { ResolvedConfig } from './config.ts'

export type BuildResult = {
  summary: string
  warnings: Warning[]
}

export const buildOnce = async (
  config: ResolvedConfig
): Promise<BuildResult> => {
  const collections = await loadCollections(config)
  const refsChanged = emitRefs(collections, config.stylesDir)
  const project = loadProject(config.appRoot, config.renders)
  const env = emitEnv(project, config)
  const css = await emitCss(project, {
    appRoot: config.appRoot,
    stylesDir: config.stylesDir,
    cssDir: config.cssDir,
    mainCssFile: config.mainCssFile,
    media: config.shortcuts,
    floors: config.floors,
    importFloors: config.importFloors,
    tokensCss: tokensCss(collections),
  })
  const warnings = [
    ...checkCollections(collections),
    ...lintProject(project, {
      appRoot: config.appRoot,
      stylesDir: config.stylesDir,
    }),
  ]
  const summary =
    `скелетов: ${project.styled.length}, ` +
    `справочники: ${refsChanged ? 'обновлены' : 'без изменений'}, ` +
    `env: ${env.changed ? 'обновлён' : 'без изменений'}, ` +
    `css: ${css.changed ? 'обновлён' : 'без изменений'}`
  return { summary, warnings }
}
