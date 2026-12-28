#!/usr/bin/env node
// esm-styles v2 — CLI.
//   esm-styles build [config]   все продукты разово (умолчание)
//   esm-styles watch [config]   непрерывный режим
//   esm-styles gen   [config]   справочники + esm-styles-env.ts
//   esm-styles css   [config]   справочники + CSS по этажам
//   esm-styles lint  [config]   жёлтая диагностика (--all — и слабые сигналы)
//   esm-styles migrate <из> [config]   v1 .styles.mjs → v2 .styles.ts
//   esm-styles skill [папка] [--global]  подключить скилл для агентов
// [config] — путь к esm-styles.config.ts; по умолчанию ищется в cwd.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { loadConfig, v2Root } from './config.ts'
import {
  loadCollections,
  emitRefs,
  checkCollections,
} from './collections.ts'
import { loadProject } from './pipeline.ts'
import { emitEnv } from './emit-env.ts'
import { lintProject, formatWarnings } from './lint-core.ts'
import { buildOnce } from './run.ts'
import { checkShortcuts } from './shortcuts.ts'
import { migrateSource } from './migrate.ts'
import { watchProject } from './watch.ts'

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
    `reference modules${refsChanged ? '' : ' (unchanged)'}: ${env.refModules.join(', ')}; ` +
      `esm-styles-env.ts${env.changed ? '' : ' (unchanged)'}: ` +
      `${project.styled.length} skeletons (${project.styled
        .map((c) => c.name)
        .join(', ')})` +
      (project.transparent.length
        ? `, transparent: ${project.transparent.map((c) => c.name).join(', ')}`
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
    ...checkShortcuts(config),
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
  const watcher = await watchProject({
    configPath: configArg,
    onBuild: ({ reason, summary, warnings, ms }) => {
      console.log(`\n[${time()}] ${reason} → ${summary}, ${ms}ms`)
      console.log(formatWarnings(warnings))
    },
    onError: (error, reason) => {
      console.error(`\n[${time()}] ${reason} → error:`, error)
    },
  })
  console.log(
    `watcher: watching ${path.relative(process.cwd(), watcher.appRoot) || '.'}`
  )
}

const migrate = async (): Promise<void> => {
  const fromDir = positional[0] && path.resolve(positional[0])
  if (!fromDir || !fs.existsSync(fromDir)) {
    throw new Error(
      'esm-styles migrate <folder-with-v1-styles> [config] [--into <subfolder>]'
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
      allNotes.push(`${rel} — skipped: ${path.relative(process.cwd(), target)} already exists`)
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
      notes = [...notes, `${rel} — the import ${spec} could not be resolved — do it by hand`]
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

  console.log(`migrated: ${written} of ${sources.length}`)
  if (allNotes.length) {
    console.log(`\nby hand (${allNotes.length}):`)
    for (const n of allNotes) console.log(`  ${n}`)
  }
  console.log(
    '\nnext: run the formatter, then esm-styles build — red from tsc' +
      ' and warnings from the linter are your manual finishing plan'
  )
}

/**
 * Скилл для агентов лежит в пакете, но npm скиллы не устанавливает: Claude
 * Code читает их из ~/.claude/skills или .claude/skills проекта.
 *
 * В проект — ОТНОСИТЕЛЬНАЯ ссылка на node_modules: её можно закоммитить,
 * у коллеги она укажет в его собственный node_modules, и скилл всегда той же
 * версии, что и установленный пакет. Абсолютная ссылка коммитится бессмысленно
 * — путь чужой машины.
 *
 * Глобально — КОПИЯ: глобальный скилл переживает и удаление того проекта,
 * из которого его поставили, и снос его node_modules. Ценой того, что после
 * обновления пакета команду надо позвать снова — о чём и говорим вслух.
 */
const skill = async (): Promise<void> => {
  const source = path.join(v2Root, 'skill')
  if (!fs.existsSync(path.join(source, 'SKILL.md'))) {
    throw new Error(`the skill is not in the package: ${source}`)
  }
  const global = args.includes('--global')
  const target = global
    ? path.join(os.homedir(), '.claude', 'skills', 'esm-styles-v2')
    : path.resolve(positional[0] ?? '.', '.claude', 'skills', 'esm-styles-v2')

  fs.mkdirSync(path.dirname(target), { recursive: true })
  if (fs.lstatSync(target, { throwIfNoEntry: false })) {
    fs.rmSync(target, { recursive: true, force: true })
  }

  if (global) {
    fs.cpSync(source, target, { recursive: true, dereference: true })
    console.log(
      `skill copied: ${target}\n` +
        'available in every project of this user; ' +
        'run this again after upgrading the package'
    )
    return
  }

  const relative = path.relative(path.dirname(target), source)
  fs.symlinkSync(relative, target)
  console.log(
    `skill linked: ${target} → ${relative}\n` +
      'commit .claude/skills/ and the whole team gets it — ' +
      'the link is relative, so it points at their own node_modules'
  )
}

const usage = [
  'esm-styles — a seeing CSS compiler: .tsx + .styles.ts pairs',
  '',
  '  esm-styles build [config]     everything: references, types, CSS, diagnostics',
  '  esm-styles watch [config]     the same, continuously',
  '  esm-styles gen   [config]     only the $-references and esm-styles-env.ts',
  '  esm-styles css   [config]     only the CSS, floor by floor',
  '  esm-styles lint  [config]     only the warnings (--all adds the weak signals)',
  '  esm-styles migrate <dir>      v1 .styles.mjs → v2 .styles.ts',
  '  esm-styles skill [dir]        link the agent skill into .claude/skills (--global)',
  '',
  '[config] defaults to ./esm-styles.config.ts',
  'Docs: README.md and NOTATION.md inside the package.',
].join('\n')

const help = async (): Promise<void> => {
  console.log(usage)
}

const commands: Record<string, () => Promise<void>> = {
  help,
  '--help': help,
  '-h': help,
  skill,
  build,
  watch: watchMode,
  gen,
  css,
  lint,
  migrate,
}

const run = commands[command]
if (!run) {
  console.error(`unknown command "${command}"\n\n${usage}`)
  process.exit(1)
}
try {
  await run()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
