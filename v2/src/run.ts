// esm-styles v2 — один прогон всех продуктов зрячего ядра:
// коллекции ($-справочники + tokens.css) → скелеты → env → CSS → жёлтое.
// Используется CLI (разово) и watcher'ом (на каждое изменение).

import fs from 'node:fs'
import path from 'node:path'
import { writeIfChanged } from './write.ts'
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
  /** всё, что сборщик записал: watcher не должен будить себя сам */
  outputs: string[]
  /** менялся ли CSS — по этому решают, дёргать ли перезагрузку страницы */
  cssChanged: boolean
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
    nest: config.nestSelectors,
    flatSpecificity: config.flatSpecificity,
    tokensCss: tokensCss(collections),
  })
  // Метка версии: меняется только вместе с CSS. Приложение подставляет её
  // в '?v=' — без этого браузер держит старый файл по тому же адресу,
  // а обновлять метку на каждый прогон значит ломать кэш впустую.
  let stampChanged = false
  let stampFile: string | undefined
  if (config.timestamp) {
    const file = path.resolve(
      config.appRoot,
      config.timestamp.path,
      config.timestamp.fileName ?? 'styles-version.ts'
    )
    stampFile = file
    if (css.changed || !fs.existsSync(file)) {
      stampChanged = writeIfChanged(
        file,
        `// Сгенерировано esm-styles v2: версия выпущенного CSS.\n` +
          `export default ${Date.now()}\n`
      )
    }
  }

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
    `css: ${css.changed ? 'обновлён' : 'без изменений'}` +
    (stampChanged ? ', метка версии обновлена' : '')
  return {
    summary,
    warnings,
    cssChanged: css.changed,
    outputs: [
      ...css.files,
      config.envFile,
      ...env.refModules.map((n) => path.join(config.stylesDir, `${n}.ts`)),
      ...(stampFile ? [stampFile] : []),
    ],
  }
}
