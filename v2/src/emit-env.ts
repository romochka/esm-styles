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
  shortcuts?: Record<string, string>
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
      ? `\`.${c.name}\` — ${c.source}; корень не определён ` +
        `(класс уходит в чужой компонент), структура не проверяется`
      : `\`.${c.name}\` — ${c.source}; корень полиморфный, тег в селектор не идёт`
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
    (name) => `declare const ${name}: (typeof import('./${name}'))['default']`
  )

  const t = opts.typesImport
  const shortcuts = Object.keys(opts.shortcuts ?? {}).sort()
  const env = `// Сгенерировано esm-styles v2 — руками не редактировать.
// Перегенерация: esm-styles gen (или watch).
//
// 1. Справочники — ambient-глобалы: среда исполнения стилей даёт их сама.
// 2. Markup — скелеты разметки, извлечённые из .tsx-половинок пар.
//    Нотация та же, что в стилях: тег — элемент, camelCase — класс,
//    PascalCase — граница компонента. Скелет — это стиль без свойств.
//    Экспорт стиля — сам корневой узел: вершины с тегом корня нет.
//    Узел знает себя и прямых детей; сокращённые пути и незнакомые теги
//    проходят общим хвостом, разбирает их линтер (жёлтое).

${refLines.join('\n')}

type StyleOf<M> = import('${t}').StyleOf<M>
type GlobalStyle = import('${t}').GlobalStyle

declare namespace Markup {
  type Css = import('${t}').CssProperties
  type CssValue = import('${t}').CssValue
  type Special<S> = import('${t}').SpecialKeys<S>
  type Boundary = import('${t}').Boundary
  type Free = import('${t}').Style
  type Keyframes = import('${t}').Keyframes
  type PropertyRule = import('${t}').PropertyRule

  /** Ключ решается значением: примитив — CSS-свойство, объект — класс-тёзка. */
  type CssOrNode = { [K in keyof Css]?: Css[K] | object }
  type TagName = ${[...htmlTags].sort().map((t2) => `'${t2}'`).join(' | ')}
  /** Хвост из тегов: сокращённые пути и разметка, которой мы не видели.
   *  Структуру за таким прыжком мы не знаем — знаем только, что это узел,
   *  поэтому значение свободное: имена и значения CSS-свойств проверяются
   *  и подсказываются по-прежнему, а дерево — забота линтера.
   *  Значение — объект, поэтому \`aside: 'x'\` остаётся ошибкой.
   *  Own — собственные дети узла: они объявлены точно и в хвост не входят,
   *  иначе объявление конфликтовало бы с унаследованным (TS2430). */
  type AnyTag<Own extends string = never> = Partial<
    Record<Exclude<TagName, Own>, Free>
  >
  /** '@шорткаты' из конфига — автодополняются, опечатка краснеет.
   *  Шорткатов нет — Record<never, S>: пустой набор ключей, но параметр
   *  использован (index-сигнатура с never незаконна, TS1268). */
  type Shortcuts<S> = ${
    shortcuts.length
      ? `{ ${shortcuts.map((s) => `'${s}'?: S`).join('; ')} }`
      : 'Record<never, S>'
  }
  /** Общая часть каждого узла; собственные ключи узел объявляет сам,
   *  и объявленный член перекрывает одноимённый из общей части. */
  type Node<S, Own extends string = never> =
    CssOrNode & Special<S> & AnyTag<Own> & Shortcuts<S>

${project.styled.map((c) => emitComponent(c, shortcuts)).join('\n\n')}
}
`

  const changed = writeIfChanged(opts.envFile, env)
  return { changed, refModules }
}
