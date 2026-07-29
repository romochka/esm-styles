#!/usr/bin/env node
// esm-styles v2 — CLI.
//   esm-styles build [config]   все продукты разово (умолчание)
//   esm-styles watch [config]   непрерывный режим
//   esm-styles gen   [config]   справочники + esm-styles-env.ts
//   esm-styles css   [config]   справочники + CSS по этажам
//   esm-styles lint  [config]   жёлтая диагностика (--all — и слабые сигналы)
//   esm-styles migrate <из> [config]   v1 .styles.mjs → v2 .styles.ts
// [config] — путь к esm-styles.config.ts; по умолчанию ищется в cwd.

import fs, { watch } from 'node:fs'
import path from 'node:path'
import { loadConfig } from './config.ts'
import {
  loadCollections,
  emitRefs,
  checkCollections,
} from './collections.ts'
import { loadProject } from './pipeline.ts'
import { emitEnv } from './emit-env.ts'
import { lintProject, formatWarnings } from './lint-core.ts'
import { buildOnce } from './run.ts'
import { migrateSource } from './migrate.ts'

const [, , command = 'build', ...args] = process.argv
// путь к конфигу ищем среди позиционных: флаги ('--all') им не являются
const positional = args.filter((a) => !a.startsWith('--'))
const configArg = command === 'migrate' ? positional[1] : positional[0]
const time = () => new Date().toTimeString().slice(0, 8)

const build = async (): Promise<void> => {
  const config = await loadConfig(configArg)
  const { summary, warnings } = await buildOnce(config)
  console.log(summary)
  console.log(formatWarnings(warnings))
}

const gen = async (): Promise<void> => {
  const config = await loadConfig(configArg)
  const collections = await loadCollections(config)
  const refsChanged = emitRefs(collections, config.stylesDir)
  const project = loadProject(config.appRoot, config.renders)
  const env = emitEnv(project, config)
  console.log(
    `справочники${refsChanged ? '' : ' (без изменений)'}: ${env.refModules.join(', ')}; ` +
      `esm-styles-env.ts${env.changed ? '' : ' (без изменений)'}: ` +
      `${project.styled.length} скелетов (${project.styled
        .map((c) => c.name)
        .join(', ')})` +
      (project.transparent.length
        ? `, прозрачные: ${project.transparent.map((c) => c.name).join(', ')}`
        : '')
  )
}

const css = async (): Promise<void> => {
  const config = await loadConfig(configArg)
  const { summary } = await buildOnce(config)
  console.log(summary)
}

const lint = async (): Promise<void> => {
  // слабый сигнал покрытия (элементы без правил) — только по запросу
  const all = args.includes('--all')
  const config = await loadConfig(configArg)
  const collections = await loadCollections(config)
  const project = loadProject(config.appRoot, config.renders)
  const warnings = [
    ...checkCollections(collections),
    ...lintProject(project, {
      appRoot: config.appRoot,
      stylesDir: config.stylesDir,
      all,
    }),
  ]
  console.log(formatWarnings(warnings))
  // ошибки линтера — то, что tsc выразить не мог; сборку они валят
  if (warnings.some((w) => w.severity === 'error')) process.exitCode = 1
}

const watchMode = async (): Promise<void> => {
  let appRoot = ''
  // Всё, что сборщик записал сам: иначе он будит себя своим же выхлопом
  // (метка версии — .ts рядом со стилями, справочники, env).
  const own = new Set<string>()
  const run = async (reason: string): Promise<void> => {
    const started = Date.now()
    try {
      const config = await loadConfig(configArg)
      appRoot = config.appRoot
      const { summary, warnings, outputs } = await buildOnce(config)
      for (const file of outputs) own.add(path.resolve(file))
      console.log(`\n[${time()}] ${reason} → ${summary}, ${Date.now() - started}ms`)
      console.log(formatWarnings(warnings))
    } catch (error) {
      console.error(`\n[${time()}] ${reason} → ошибка:`, error)
    }
  }

  await run('старт')

  let timer: ReturnType<typeof setTimeout> | undefined
  const trigger = (reason: string): void => {
    clearTimeout(timer)
    timer = setTimeout(() => void run(reason), 80)
  }

  watch(appRoot, { recursive: true }, (_event, filename) => {
    if (!filename) return
    if (!filename.endsWith('.tsx') && !filename.endsWith('.ts')) return
    if (filename.includes('node_modules')) return
    if (own.has(path.resolve(appRoot, filename))) return // свой выхлоп
    trigger(filename)
  })

  // конфиг может лежать вне appRoot (например, в соседнем пакете)
  const config = await loadConfig(configArg)
  if (!config.configFile.startsWith(appRoot + path.sep)) {
    watch(path.dirname(config.configFile), (_event, filename) => {
      if (filename === path.basename(config.configFile)) trigger(filename)
    })
  }

  console.log(`watcher: слежу за ${path.relative(process.cwd(), appRoot) || '.'}`)
}

const migrate = async (): Promise<void> => {
  const fromDir = positional[0] && path.resolve(positional[0])
  if (!fromDir || !fs.existsSync(fromDir)) {
    throw new Error(
      'esm-styles migrate <папка-с-v1-стилями> [config] [--into <подпапка>]'
    )
  }
  // v1-этаж обычно ложится в свою подпапку стилей: без этого дерево
  // источника вклеивается в корень stylesPath и теряет имя этажа
  const intoFlag = args.indexOf('--into')
  const into = intoFlag >= 0 ? (args[intoFlag + 1] ?? '') : ''
  const config = await loadConfig(configArg)
  const project = loadProject(config.appRoot, config.renders)
  const skeletons = new Map(project.styled.map((c) => [c.name, c.root]))

  const sources = (fs.readdirSync(fromDir, { recursive: true }) as string[])
    .filter((f) => f.endsWith('.styles.mjs'))
    .filter((f) => !f.includes('node_modules'))
    .sort()

  let written = 0
  const allNotes: string[] = []
  for (const rel of sources) {
    const target = path.join(
      config.stylesDir,
      into,
      rel.replace(/\.styles\.mjs$/, '.styles.ts')
    )
    if (fs.existsSync(target)) {
      allNotes.push(`${rel} — пропущен: ${path.relative(process.cwd(), target)} уже существует`)
      continue
    }
    const source = fs.readFileSync(path.join(fromDir, rel), 'utf8')
    let { output, notes } = migrateSource(source, rel, skeletons)

    // '@/x.mjs' (v1-алиас) → относительный путь: ищем файл вверх от fromDir
    output = output.replace(/from '(@\/[^']+)'/g, (original, spec: string) => {
      let dir = fromDir
      while (true) {
        const candidate = path.join(dir, spec.slice(2))
        if (fs.existsSync(candidate)) {
          let relative = path.relative(path.dirname(target), candidate)
          if (!relative.startsWith('.')) relative = `./${relative}`
          return `from '${relative}'`
        }
        const parent = path.dirname(dir)
        if (parent === dir) break
        dir = parent
      }
      notes = [...notes, `${rel} — импорт ${spec} не разрешён — руками`]
      return original
    })

    // относительные импорты соседних стилей: сосед тоже мигрировал в .ts
    output = output.replace(
      /from '(\.[^']+)\.styles\.mjs'/g,
      "from '$1.styles.ts'"
    )

    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, output)
    written++
    allNotes.push(...notes)
  }

  console.log(`мигрировано: ${written} из ${sources.length}`)
  if (allNotes.length) {
    console.log(`\nруками (${allNotes.length}):`)
    for (const n of allNotes) console.log(`  ${n}`)
  }
  console.log(
    '\nдальше: прогони форматтер, затем esm-styles build — красное у tsc' +
      ' и жёлтое у линтера = план ручной доводки'
  )
}

const commands: Record<string, () => Promise<void>> = {
  build,
  watch: watchMode,
  gen,
  css,
  lint,
  migrate,
}

const run = commands[command]
if (!run) {
  console.error(
    `неизвестная команда «${command}»\n` +
      `команды: build | watch | gen | css | lint — [путь/к/esm-styles.config.ts]`
  )
  process.exit(1)
}
try {
  await run()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
