// esm-styles v2 — сборка плагина языковой службы в один CommonJS-файл.
//
// tsserver грузит плагины через require, синхронно, и .ts исполнять не умеет.
// Поэтому единственное место, где нам нужен бандл, — здесь. TypeScript
// оставляем внешним: он всегда есть рядом с tsserver'ом, а тащить восемь
// мегабайт в плагин незачем.

import fs from 'node:fs'
import path from 'node:path'
import esbuild from 'esbuild'
import { v2Root } from './config.ts'
import { writeIfChanged } from './write.ts'

// tsserver ищет плагин своим резолвером, а не require.resolve: карту exports
// он не смотрит и пробует только <пакет>/plugin/package.json, /plugin/index.js
// и подобное. Отсюда и имя файла, и своя package.json рядом с ним: пакет
// целиком — ESM, а этот файл должен остаться CommonJS.
const outdir = path.join(v2Root, 'plugin')
const outfile = path.join(outdir, 'index.js')

fs.mkdirSync(outdir, { recursive: true })
writeIfChanged(
  path.join(outdir, 'package.json'),
  JSON.stringify({ type: 'commonjs', main: 'index.js' }, null, 2) + '\n'
)

await esbuild.build({
  entryPoints: [path.join(v2Root, 'src', 'ts-plugin.ts')],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node18',
  external: ['typescript'],
  // В CJS-выводе esbuild подменяет import.meta пустым объектом, и
  // createRequire(import.meta.url) молча ломается — а от него зависит
  // список CSS-свойств. Возвращаем ссылку на сам файл.
  banner: {
    js:
      '// Сгенерировано esm-styles v2 из src/ts-plugin.ts — не редактировать.\n' +
      'const __esm_styles_url = require("node:url").pathToFileURL(__filename).href;',
  },
  define: { 'import.meta.url': '__esm_styles_url' },
  // tsserver ждёт, что module.exports — сама функция-фабрика,
  // а esbuild кладёт её в .default
  footer: { js: 'module.exports = module.exports.default' },
})

console.log(`плагин собран: ${path.relative(process.cwd(), outfile)}`)
