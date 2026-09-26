// esm-styles v2 — продукт «типы»: эмиссия esm-styles-env.ts из скелетов.
// Чистая функция от снапшота проекта; зовут CLI (gen.ts) и watcher (watch.ts).

import fs from 'node:fs'
import path from 'node:path'
import type { Project, ProjectComponent } from './pipeline.ts'
import type { SkeletonNode } from './skeleton.ts'
import { classKey, htmlTags } from './css-props.ts'
import { writeIfChanged } from './write.ts'

export type EmitOptions = {
  stylesDir: string
  envFile: string
  typesImport: string
  /** '@шорткаты' из конфига — эмитятся явными ключами (опечатка краснеет) */
  shortcuts?: Record<string, unknown>
}

export type EmitResult = {
  changed: boolean
  refModules: string[]
}

/**
 * Один узел скелета. Описывает только СЕБЯ и прямых детей: свои классы,
 * границы дочерних компонентов, дочерние элементы, шорткаты. Всё прочее —
 * общий хвост (AnyTag: любой известный тег, Special: псевдо/атрибуты/медиа).
 * Перечислять потомков каждому узлу незачем: это давало квадратичный рост,
 * а сокращённые пути всё равно разбирает линтер.
 *
 * Ключ-объект против ключа-примитива различает CssOrNode: `color: 'green'` —
 * свойство, `color: {…}` — класс-тёзка.
 */
const emitNode = (
  node: SkeletonNode,
  name: string,
  qualified: string,
  depth: number,
  shortcuts: string[],
  isRoot: boolean,
  out: string[],
  /** дополнительные объявления в namespace узла (короткие имена на корне) */
  extra: string[] = []
): void => {
  const pad = '  '.repeat(depth)
  const entries: string[] = []

  for (const cls of node.classes) entries.push(`${classKey(cls)}?: ${qualified}`)
  for (const usage of node.components) {
    // имя может оказаться невалидным идентификатором — ключ квотируем
    const key = /^[A-Za-z_$][\w$]*$/.test(usage.name)
      ? usage.name
      : `'${usage.name}'`
    entries.push(`${key}?: Boundary`)
  }
  for (const child of node.children) {
    entries.push(`${child.tag}?: ${qualified}.${child.tag}`)
  }

  if (node.free) {
    // зона контента или неопределимый корень: разметки нет, ключи не
    // проверяются, но значения свойств — по-прежнему слой 1 (Free = Style)
    const members = new Set<string>([qualified])
    for (const child of node.children) members.add(`${qualified}.${child.tag}`)
    // на корне тут же живут @keyframes/@property: их тип обязан быть
    // подмножеством общей index-сигнатуры, иначе TS2413
    if (isRoot) members.add('Keyframes').add('PropertyRule')
    entries.unshift(
      `[k: string]: Free | CssValue | ${[...members].join(' | ')} | undefined`
    )
  } else {
    // картезиана запятых: части могут указывать на разные узлы, поэтому
    // значение проверяется против узкого union (сам узел + прямые дети) —
    // этого хватает, чтобы ловить негодные значения; состав частей (опечатки,
    // несуществующие элементы) разбирает линтер
    const commaTargets = [
      qualified,
      ...node.children.map((child) => `${qualified}.${child.tag}`),
    ]
    entries.unshift(
      '[k: `${string},${string}`]: ' + `${commaTargets.join(' | ')} | undefined`
    )
    // классы элемента неизвестны (className не сводится к литералам):
    // принимаем любой ключ. Дети объявлены выше и остаются строгими —
    // index-сигнатура интерфейса не размывает объявленных членов.
    //
    // Тип значения не `unknown`: без контекстного типа литералы внутри
    // расширяются ('none' → string), и такой фрагмент потом никуда не лезет.
    // `object` нужен, чтобы сигнатура покрывала унаследованные члены.
    if (node.openClasses) {
      entries.push('[k: string]: Free | CssValue | object | undefined')
    }
  }

  if (isRoot) {
    entries.push('[k: `@keyframes ${string}`]: Keyframes')
    entries.push('[k: `@property --${string}`]: PropertyRule')
  }

  // интерфейсы, не type aliases: самоссылки (классы, Special<Self>)
  // для интерфейсов законны, а не TS2456
  const ownTags = node.children.map((child) => `'${child.tag}'`).join(' | ')
  const base = node.free
    ? `Css, Special<${qualified}>`
    : `Node<${qualified}${ownTags ? `, ${ownTags}` : ''}>`
  out.push(
    `${pad}interface ${name} extends ${base} {`,
    ...entries.map((e) => `${pad}  ${e}`),
    `${pad}}`
  )

  if (node.children.length || extra.length) {
    out.push(`${pad}namespace ${name} {`)
    for (const child of node.children) {
      emitNode(
        child,
        child.tag,
        `${qualified}.${child.tag}`,
        depth + 1,
        shortcuts,
        false,
        out
      )
    }
    for (const line of extra) out.push(`${pad}  ${line}`)
    out.push(`${pad}}`)
  }
}

/**
 * Короткие имена узлов: `Markup.Serp.article` вместо
 * `Markup.Serp.ol.li.article`. Ровно то же сокращение, что и в стилях —
 * если тег под компонентом один, называть его полным путём незачем.
 * Неоднозначные (несколько узлов с таким тегом) не сокращаем: пусть автор
 * укажет путь, как и в стилях. Нужно это фрагментам: большой компонент
 * делят на модули, и каждому модулю надо назвать свой узел.
 */
const shortAliases = (root: SkeletonNode, component: string): string[] => {
  const paths = new Map<string, string[]>()
  const walk = (node: SkeletonNode, trail: string[]): void => {
    for (const child of node.children) {
      const path = [...trail, child.tag]
      const seen = paths.get(child.tag)
      if (seen) seen.push(path.join('.'))
      else paths.set(child.tag, [path.join('.')])
      walk(child, path)
    }
  }
  walk(root, [])

  const direct = new Set(root.children.map((c) => c.tag))
  return [...paths]
    .filter(([tag, found]) => found.length === 1 && !direct.has(tag))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tag, found]) => `type ${tag} = ${component}.${found[0]}`)
}

const emitComponent = (c: ProjectComponent, shortcuts: string[]): string => {
  // корень неопределим (класс отдан чужому компоненту) — говорим это вслух
  // в подсказке: структура здесь не проверяется, селектор будет `.Name`
  const head = c.rootTagKnown
    ? `\`<${c.root.tag} className="${c.name}">\` — ${c.source}`
    : c.root.free
      ? `\`.${c.name}\` — ${c.source}; the root is undetermined ` +
        `(the class goes into someone else's component), the structure is not checked`
      : `\`.${c.name}\` — ${c.source}; the root is polymorphic, the tag does not go into the selector`
  const out: string[] = [`  /** ${head} */`]
  emitNode(c.root, c.name, c.name, 1, shortcuts, true, out, shortAliases(c.root, c.name))
  return out.join('\n')
}

export const emitEnv = (project: Project, opts: EmitOptions): EmitResult => {
  const refModules = fs
    .readdirSync(opts.stylesDir)
    .filter((f) => f.startsWith('$') && f.endsWith('.ts'))
    .map((f) => path.basename(f, '.ts'))
    .sort()

  const refLines = refModules.map(
    (name) => `const ${name}: (typeof import('./${name}'))['default']`
  )

  const t = opts.typesImport
  const shortcuts = Object.keys(opts.shortcuts ?? {}).sort()
  const env = `// Generated by esm-styles v2 — do not edit by hand.
// Regenerate with: esm-styles gen (or watch).
//
// 1. Reference modules are ambient globals: the style runtime provides them itself.
// 2. Markup holds the markup skeletons extracted from the .tsx halves of the pairs.
//    The notation is the same as in styles: a tag is an element, camelCase is a class,
//    PascalCase is a component boundary. A skeleton is a style without properties.
//    A style export is the root node itself: there is no vertex for the root tag.
//    A node knows itself and its direct children; shortcut paths and unfamiliar tags
//    pass through the common tail, and the linter sorts them out (warnings).
//
// Everything lives inside 'declare global' on purpose. A file with no top-level
// import or export is a script, and its declarations are global by themselves —
// but only until someone sets moduleDetection: "force" in tsconfig, which Vite
// now scaffolds by default. Then this file becomes a module and every global
// silently disappears, leaving "Cannot find name" with no hint why. A module
// that explicitly augments the global scope works under either setting.

export {}

declare global {

${refLines.join('\n')}

type StyleOf<M> = import('${t}').StyleOf<M>
type GlobalStyle = import('${t}').GlobalStyle

namespace Markup {
  type Css = import('${t}').CssProperties
  type CssValue = import('${t}').CssValue
  type Special<S> = import('${t}').SpecialKeys<S>
  type Boundary = import('${t}').Boundary
  type Free = import('${t}').Style
  type Keyframes = import('${t}').Keyframes
  type PropertyRule = import('${t}').PropertyRule

  /** The key is decided by its value: a primitive is a CSS property,
   *  an object is a class that shares the property's name. */
  type CssOrNode = { [K in keyof Css]?: Css[K] | object }
  type TagName = ${[...htmlTags].sort().map((t2) => `'${t2}'`).join(' | ')}
  /** The tail of tags: shortcut paths and markup we have not seen.
   *  We do not know the structure beyond such a jump — only that it is a node,
   *  so the value is free: the names and values of CSS properties are still
   *  checked and completed, while the tree is the linter's business.
   *  The value is an object, so \`aside: 'x'\` remains an error.
   *  Own lists the node's own children: they are declared precisely and stay
   *  out of the tail, otherwise the declaration would clash with the
   *  inherited one (TS2430). */
  type AnyTag<Own extends string = never> = Partial<
    Record<Exclude<TagName, Own>, Free>
  >
  /** '@shortcuts' from the config — they are completed, and a typo turns red.
   *  No shortcuts means Record<never, S>: an empty set of keys, yet the
   *  parameter is used (an index signature with never is illegal, TS1268). */
  type Shortcuts<S> = ${
    shortcuts.length
      ? `{ ${shortcuts.map((s) => `'${s}'?: S`).join('; ')} }`
      : 'Record<never, S>'
  }
  /** The shared part of every node; a node declares its own keys itself,
   *  and a declared member overrides the one of the same name in the shared part. */
  type Node<S, Own extends string = never> =
    CssOrNode & Special<S> & AnyTag<Own> & Shortcuts<S>

${project.styled.map((c) => emitComponent(c, shortcuts)).join('\n\n')}
}

}
`

  const changed = writeIfChanged(opts.envFile, env)
  return { changed, refModules }
}
