// Сверка каскада: меняет ли flatSpecificity то, что видит глаз.
//
//   node v2/tools/check-cascade.mjs путь/к/esm-styles.config.ts
//
// Проверка не байтовая — выхлоп меняется намеренно. Проверяем другое:
// для каждого элемента известной разметки победитель по каждому свойству
// должен остаться тем же.
//
// Приблизительность матчера безвредна: он один и тот же в обоих прогонах,
// поэтому неточность сокращается — мы сравниваем два прогона друг с другом,
// а не вычисляем истину.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { loadConfig } from '../src/config.ts'
import { loadProject } from '../src/pipeline.ts'
import { loadCollections, tokensCss } from '../src/collections.ts'
import { emitCss } from '../src/emit-css.ts'
import { splitSteps } from '../src/nest-css.ts'

const config = await loadConfig(process.argv[2])
const collections = await loadCollections(config)
const project = loadProject(config.appRoot, config.renders)
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cascade-'))

// --- 1. Два прогона: как есть и с обнулённым весом предков ---------------------

const build = async (flatSpecificity) => {
  const dir = path.join(root, flatSpecificity ? 'flat' : 'plain')
  fs.mkdirSync(dir, { recursive: true })
  await emitCss(project, {
    appRoot: config.appRoot,
    stylesDir: config.stylesDir,
    cssDir: dir,
    mainCssFile: config.mainCssFile,
    media: config.shortcuts,
    tokensCss: tokensCss(collections),
    floors: config.floors.map((f) => ({ name: f.name, include: f.include })),
    importFloors: config.importFloors,
    nest: false, // разбирать плоское проще, а вложенность здесь ни при чём
    flatSpecificity,
  })
  return dir
}

/** Плоский CSS → [{ at, selectors, decls }] в порядке файла. */
const parse = (source) => {
  // комментарий перед `@layer` слипался с ним, и весь этаж уезжал
  // в один «селектор» — отсюда нулевое покрытие в первой версии сверки
  const css = source.replace(/\/\*[\s\S]*?\*\//g, '')
  const out = []
  const at = []
  let i = 0
  let head = ''
  while (i < css.length) {
    const c = css[i]
    if (c === '{') {
      const title = head.trim()
      head = ''
      i++
      if (title.startsWith('@')) {
        at.push(title)
        continue
      }
      // тело правила — до закрывающей скобки
      let body = ''
      let depth = 1
      while (i < css.length && depth > 0) {
        if (css[i] === '{') depth++
        if (css[i] === '}') depth--
        if (depth > 0) body += css[i]
        i++
      }
      out.push({
        at: [...at],
        selectors: title.split(',').map((s) => s.trim()).filter(Boolean),
        decls: body
          .split(';')
          .map((d) => d.trim())
          .filter(Boolean)
          .map((d) => `${d};`),
      })
      continue
    }
    if (c === '}') {
      at.pop()
      head = ''
      i++
      continue
    }
    head += c
    i++
  }
  return out
}

const readFloors = (dir) =>
  config.floors.map((floor) => {
    const file = path.join(dir, `${floor.name}.css`)
    return fs.existsSync(file) ? parse(fs.readFileSync(file, 'utf8')) : []
  })

// --- 2. Вселенная элементов ----------------------------------------------------
// Разворачиваем компоненты друг в друга: селектор может пересечь границу,
// значит и цепочка предков должна её пересекать.

const byName = new Map(project.styled.map((c) => [c.name, c]))
const elements = []
const walkNode = (node, chain, seen, depth) => {
  const here = [...chain, { tag: node.tag, classes: node.classes }]
  elements.push(here)
  for (const usage of node.components) {
    const child = byName.get(usage.name)
    if (!child || seen.has(usage.name) || depth > 5) continue
    walkNode(child.root, here, new Set([...seen, usage.name]), depth + 1)
  }
  for (const kid of node.children) walkNode(kid, here, seen, depth)
}
for (const c of project.styled) walkNode(c.root, [], new Set([c.name]), 0)

// --- 3. Матчер и специфичность ---------------------------------------------------

const hits = (el, text) => {
  if (!el) return false
  const tag = text.match(/^([a-z][\w-]*|\*)/)?.[1]
  if (tag && tag !== '*' && el.tag !== tag) return false
  return [...text.matchAll(/\.([\w-]+)/g)]
    .map((m) => m[1])
    .every((c) => el.classes.includes(c))
}

const unwrap = (selector) =>
  selector.replace(/:where\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g, '$1')

const matches = (chain, selector) => {
  const steps = splitSteps(unwrap(selector))
  const walk = (si, ci) => {
    if (si < 0) return true
    if (ci < 0) return false
    if (!hits(chain[ci], steps[si].text)) {
      // потомок может стоять выше; ребёнок — нет
      return steps[si + 1] && steps[si + 1].combinator !== '>'
        ? walk(si, ci - 1)
        : false
    }
    return walk(si - 1, ci - 1) || (steps[si + 1]?.combinator !== '>' && walk(si, ci - 1))
  }
  return walk(steps.length - 1, chain.length - 1)
}

const specificity = (selector) => {
  const bare = selector.replace(/:where\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '')
  const b =
    (bare.match(/\.[\w-]+/g) ?? []).length +
    (bare.match(/\[[^\]]*\]/g) ?? []).length +
    (bare.match(/(?<!:):(?!:)[a-z-]+/g) ?? []).length
  const c = (bare.match(/(?:^|[\s>+~])([a-z][\w-]*)/g) ?? []).length
  return b * 1000 + c
}

/** Победившее объявление по каждому свойству для каждого элемента. */
const paint = (floors) =>
  elements.map((chain) => {
    const won = new Map()
    floors.forEach((rules, layer) => {
      rules.forEach((rule, order) => {
        const best = rule.selectors
          .filter((s) => matches(chain, s))
          .map(specificity)
          .sort((a, b) => b - a)[0]
        if (best === undefined) return
        for (const decl of rule.decls) {
          const prop = decl.slice(0, decl.indexOf(':')).trim()
          const key = `${rule.at.join('|')}::${prop}`
          const prev = won.get(key)
          if (
            !prev ||
            prev.layer < layer ||
            (prev.layer === layer &&
              (prev.spec < best || (prev.spec === best && prev.order < order)))
          ) {
            won.set(key, { layer, spec: best, order, decl })
          }
        }
      })
    })
    return [...won.entries()]
      .map(([k, v]) => `${k}=${v.decl}`)
      .sort()
      .join('\n')
  })

const plainFloors = readFloors(await build(false))
console.log('правил по этажам:', plainFloors.map((r) => r.length).join(', '))
const plain = paint(plainFloors)
const flat = paint(readFloors(await build(true)))

// Сколько решений в проекте вообще зависит от специфичности. Для каждой
// пары «элемент + свойство» смотрим всех претендентов: если победитель
// по весу и победитель по порядку — разные правила, значит вес решает.
// Именно эти места flatSpecificity и может сдвинуть.
let claims = 0
let decidedBySpec = 0
for (const chain of elements) {
  const seen = new Map()
  plainFloors.forEach((rules, layer) => {
    rules.forEach((rule, order) => {
      const best = rule.selectors
        .filter((s) => matches(chain, s))
        .map(specificity)
        .sort((a, b) => b - a)[0]
      if (best === undefined) return
      for (const decl of rule.decls) {
        const key = `${rule.at.join('|')}::${decl.slice(0, decl.indexOf(':')).trim()}`
        if (!seen.has(key)) seen.set(key, [])
        seen.get(key).push({ layer, spec: best, order })
      }
    })
  })
  for (const list of seen.values()) {
    if (list.length < 2) continue
    claims++
    const top = [...list].sort((a, b) => a.layer - b.layer || a.spec - b.spec || a.order - b.order).at(-1)
    const last = [...list].sort((a, b) => a.layer - b.layer || a.order - b.order).at(-1)
    if (top !== last) decidedBySpec++
  }
}
console.log(
  `покрытие: ${plain.filter(Boolean).length} из ${elements.length} элементов покрашены`
)
console.log(
  `пар «элемент + свойство» с несколькими претендентами: ${claims}, ` +
    `из них вес решает вместо порядка: ${decidedBySpec}`
)

let differ = 0
for (let i = 0; i < elements.length; i++) {
  if (plain[i] === flat[i]) continue
  differ++
  if (differ <= 6) {
    const where = elements[i]
      .map((n) => n.tag + n.classes.map((c) => `.${c}`).join(''))
      .join(' > ')
    console.log(`\nРАЗОШЛОСЬ: ${where}`)
    const was = new Set(plain[i].split('\n'))
    const now = new Set(flat[i].split('\n'))
    for (const l of plain[i].split('\n')) if (!now.has(l)) console.log('  было: ', l)
    for (const l of flat[i].split('\n')) if (!was.has(l)) console.log('  стало:', l)
  }
}

console.log(`\nэлементов проверено: ${elements.length}`)
console.log(
  differ
    ? `каскад разошёлся на ${differ} элементах`
    : 'каскад не изменился ни на одном элементе'
)
fs.rmSync(root, { recursive: true, force: true })
