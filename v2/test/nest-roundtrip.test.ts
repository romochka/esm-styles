// Сверка вложенности на настоящем приложении, чужими руками.
//
// Юнит-тесты разворачивают вложенность нашим же кодом — а он может быть
// неправ одинаково в обе стороны. Здесь разворачивает esbuild: собираем
// dream дважды, плоско и вложенно, и опускаем вложенный до браузера
// без поддержки CSS Nesting. Байт в байт — значит факторизация ничего
// не изменила. Именно эта проверка поймала всплывающие объявления.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import esbuild from 'esbuild'
import { loadConfig } from '../src/config.ts'
import { loadProject } from '../src/pipeline.ts'
import { loadCollections, tokensCss } from '../src/collections.ts'
import { emitCss } from '../src/emit-css.ts'

const v2Root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('вложенный CSS разворачивается в плоский байт в байт', async () => {
  const config = await loadConfig(
    path.join(v2Root, 'dream/esm-styles.config.ts')
  )
  const collections = await loadCollections(config)
  const project = loadProject(config.appRoot, config.renders)
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'esm-nest-'))

  const build = async (nest: boolean): Promise<string> => {
    const dir = path.join(root, nest ? 'nested' : 'flat')
    fs.mkdirSync(dir, { recursive: true })
    await emitCss(project, {
      appRoot: config.appRoot,
      stylesDir: config.stylesDir,
      cssDir: dir,
      mainCssFile: config.mainCssFile,
      media: config.shortcuts,
      tokensCss: tokensCss(collections),
      // этажи без своих точек выпуска: всё складывается в одну папку
      floors: config.floors.map((f) => ({ name: f.name, include: f.include })),
      importFloors: config.importFloors,
      nest,
    })
    return dir
  }

  // target без поддержки вложенности — esbuild раскроет её сам
  const lower = (css: string): string =>
    esbuild.transformSync(css, {
      loader: 'css',
      minify: true,
      target: 'chrome110',
    }).code

  try {
    const flatDir = await build(false)
    const nestedDir = await build(true)
    const files = fs
      .readdirSync(flatDir)
      .filter((f) => f.endsWith('.css'))
      .sort()
    assert.ok(files.length > 1, 'этажи не собрались')
    for (const file of files) {
      assert.equal(
        lower(fs.readFileSync(path.join(nestedDir, file), 'utf8')),
        lower(fs.readFileSync(path.join(flatDir, file), 'utf8')),
        `${file}: развёрнутая вложенность разошлась с плоским выхлопом`
      )
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
