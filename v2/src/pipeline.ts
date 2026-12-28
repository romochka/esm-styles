// esm-styles v2 — общий конвейер: сбор скелетов проекта.
// Используется генератором (gen.ts) и линтером (lint.ts): оба смотрят
// на одну и ту же зрячую картину разметки.

import path from 'node:path'
import ts from 'typescript'
import { extractContexts, extractFile, mergeNode } from './skeleton.ts'
import { prune, type ParseCache } from './parse-cache.ts'
import { diskHost, type SourceHost } from './host.ts'
import type {
  Forward,
  ComponentSkeleton,
  ComponentUsage,
  SkeletonNode,
} from './skeleton.ts'

export type ProjectComponent = ComponentSkeleton & { source: string }

export type Project = {
  /** все компоненты, как извлечены */
  components: ProjectComponent[]
  /** границы стилей — с развёрнутыми (прозрачные вклеены) скелетами */
  styled: ProjectComponent[]
  transparent: ProjectComponent[]
}

const cloneNode = (node: SkeletonNode): SkeletonNode => ({
  tag: node.tag,
  classes: [...node.classes],
  children: node.children.map(cloneNode),
  components: node.components.map((u) => ({
    name: u.name,
    slot: u.slot ? cloneNode(u.slot) : undefined,
    classes: u.classes ? [...u.classes] : undefined,
    open: u.open,
  })),
  free: node.free,
  literalClasses: node.literalClasses ? [...node.literalClasses] : undefined,
  openClasses: node.openClasses,
  unknownTree: node.unknownTree,
  slot: node.slot,
})

const attachChild = (parent: SkeletonNode, child: SkeletonNode): void => {
  const existing = parent.children.find((c) => c.tag === child.tag)
  if (existing) mergeNode(existing, child)
  else parent.children.push(child)
}

/** Первый элемент поддерева, помеченный как слот ({children}). */
const findSlot = (node: SkeletonNode): SkeletonNode | undefined => {
  if (node.slot) return node
  for (const child of node.children) {
    const found = findSlot(child)
    if (found) return found
  }
  return undefined
}

export const loadProject = (
  appRoot: string,
  renders: Record<string, string> = {},
  host: SourceHost = diskHost,
  /** разобранное прошлыми сборками: файл с тем же текстом не разбирается */
  cache?: ParseCache
): Project => {
  const tsxFiles = host
    .listFiles(appRoot, ['.tsx'])
    .filter((f) => !f.includes('node_modules') && !f.startsWith('.'))
    .sort()

  const components: ProjectComponent[] = []
  const importsBySource = new Map<string, Map<string, string>>()
  const contextsBySource = new Map<string, string[]>()
  const touched = new Set<string>()
  for (const rel of tsxFiles) {
    const abs = path.join(appRoot, rel)
    const text = host.readFile(abs)
    if (text === undefined) continue
    touched.add(abs)
    const hit = cache?.markup.get(abs)
    const entry = hit && hit.text === text ? hit : { text, ...extractFile(abs, text) }
    if (cache && entry !== hit) cache.markup.set(abs, entry)
    // Конвейер дальше вклеивает и сливает узлы, а разобранное должно
    // пережить эту сборку нетронутым — поэтому из кэша отдаём копию.
    const own = cache ? structuredClone(entry.components) : entry.components
    for (const skeleton of own) components.push({ ...skeleton, source: rel })
    importsBySource.set(rel, cache ? new Map(entry.imports) : entry.imports)
    contextsBySource.set(rel, entry.contexts)
  }
  if (cache) prune(cache.markup, touched)
  const fileSet = new Set(tsxFiles)

  const byName = new Map<string, ProjectComponent[]>()
  for (const c of components) {
    if (!byName.has(c.name)) byName.set(c.name, [])
    byName.get(c.name)!.push(c)
  }

  // коллизия имён фатальна только для границ стилей: два styled-компонента
  // с одним классом — конфликт селекторов; прозрачные локальные хелперы
  // могут повторяться в разных файлах
  for (const [name, list] of byName) {
    const styledDupes = list.filter((c) => c.styled)
    if (styledDupes.length > 1) {
      throw new Error(
        `Two boundary components named ${name}: ` +
          styledDupes.map((c) => c.source).join(', ')
      )
    }
  }

  // Разворачивание прозрачных субкомпонентов: компонент без своего
  // PascalCase-класса на корне — не граница, а способ разбить код;
  // его разметка вклеивается в скелет владельца в точке использования.
  // Использование разрешается сначала в своём файле, потом по импорту
  // файла-владельца, потом глобально.

  // алиасы из tsconfig paths приложения ('~/*' → './app/*'):
  // алиасный импорт указывает файл так же точно, как относительный
  const aliases: { prefix: string; target: string }[] = []
  const tsconfigFile = path.join(appRoot, 'tsconfig.json')
  const tsconfigText = host.readFile(tsconfigFile)
  if (tsconfigText !== undefined) {
    const { config } = ts.readConfigFile(tsconfigFile, () => tsconfigText)
    const paths: Record<string, unknown> = config?.compilerOptions?.paths ?? {}
    for (const [pattern, targets] of Object.entries(paths)) {
      const target = Array.isArray(targets) ? targets[0] : undefined
      if (!pattern.endsWith('/*') || typeof target !== 'string') continue
      if (!target.endsWith('/*')) continue
      aliases.push({ prefix: pattern.slice(0, -1), target: target.slice(0, -1) })
    }
  }

  /** Путь импорта (относительного или алиасного) от корня приложения,
   *  ещё без расширения. Пакетный импорт — undefined. */
  const importBase = (fromSource: string, spec: string): string | undefined => {
    if (spec.startsWith('.'))
      return path.normalize(path.join(path.dirname(fromSource), spec))
    const alias = aliases.find((a) => spec.startsWith(a.prefix))
    if (!alias) return undefined
    return path.normalize(path.join(alias.target, spec.slice(alias.prefix.length)))
  }

  /** Файл проекта, на который указывает импорт (относительный или алиасный). */
  const resolveImportSource = (
    fromSource: string,
    spec: string
  ): string | undefined => {
    const base = importBase(fromSource, spec)
    if (!base) return undefined
    const variants = [
      base,
      `${base}.tsx`,
      path.join(base, 'index.tsx'),
      base.replace(/\.(js|jsx|ts)$/, '.tsx'),
    ]
    return variants.find((v) => fileSet.has(v))
  }

  /**
   * Контексты .ts-файлов читаются по требованию: только тех, на которые
   * ссылается разметка. Обходить ради них все .ts проекта незачем.
   */
  const tsContexts = new Map<string, string[]>()
  const touchedTs = new Set<string>()
  const contextsOfTs = (fromSource: string, spec: string): string[] => {
    const base = importBase(fromSource, spec)
    if (!base) return []
    const variants = [
      base,
      `${base}.ts`,
      path.join(base, 'index.ts'),
      base.replace(/\.js$/, '.ts'),
    ].filter((v) => v.endsWith('.ts'))
    for (const rel of variants) {
      if (tsContexts.has(rel)) return tsContexts.get(rel)!
      const abs = path.join(appRoot, rel)
      const text = host.readFile(abs)
      if (text === undefined) continue
      touchedTs.add(abs)
      const hit = cache?.contexts.get(abs)
      const names = hit && hit.text === text ? hit.names : extractContexts(abs, text)
      if (cache && hit?.names !== names) cache.contexts.set(abs, { text, names })
      tsContexts.set(rel, names)
      return names
    }
    return []
  }

  /** `<X>` — провайдер контекста: X объявлен через createContext в этом
   *  файле или в том, откуда импортирован. */
  const isContext = (name: string, fromSource: string): boolean => {
    if (contextsBySource.get(fromSource)?.includes(name)) return true
    const spec = importsBySource.get(fromSource)?.get(name)
    if (!spec) return false
    const target = resolveImportSource(fromSource, spec)
    if (target) return contextsBySource.get(target)?.includes(name) ?? false
    return contextsOfTs(fromSource, spec).includes(name)
  }

  const resolveUsageTarget = (
    name: string,
    fromSource: string
  ): ProjectComponent | undefined => {
    const list = byName.get(name)
    if (!list) return undefined
    const local = list.find((c) => c.source === fromSource)
    if (local) return local
    const spec = importsBySource.get(fromSource)?.get(name)
    if (spec) {
      const target = resolveImportSource(fromSource, spec)
      const imported = target && list.find((c) => c.source === target)
      if (imported) return imported
    }
    if (list.length === 1) return list[0]
    console.warn(
      `warning: "${name}" is defined in several files ` +
        `(${list.map((c) => c.source).join(', ')}), ` +
        `and the import in ${fromSource} did not point at one of them — treating it as a boundary`
    )
    return undefined
  }

  const resolving = new Set<ProjectComponent>()
  const resolved = new Map<ProjectComponent, SkeletonNode>()

  /** Вклейка JSX-детей места использования в слот прозрачной обёртки. */
  const spliceSlot = (
    sub: SkeletonNode,
    content: SkeletonNode,
    /** кто оборачивает и где им пользуются — без этого warning не с чем сверить */
    wrapper: string,
    wrapperSource: string,
    usedIn: string
  ): void => {
    const target = findSlot(sub)
    if (!target) {
      console.warn(
        `warning: <${wrapper}> (${wrapperSource}) renders no {children}, ` +
          `so the markup given to it in ${usedIn} did not reach the skeleton — ` +
          `rules for that markup will not be checked`
      )
      return
    }
    target.free = target.free || content.free
    for (const usage of content.components) {
      const existing = target.components.find((u) => u.name === usage.name)
      if (!existing) target.components.push(usage)
    }
    for (const child of content.children) attachChild(target, child)
  }

  const inlineTransparent = (node: SkeletonNode, fromSource: string): void => {
    const boundaries: ComponentUsage[] = []
    // очередь, а не обход: провайдер контекста отдаёт своих детей-компонентов
    // в ту же точку, и их тоже надо разрешить
    const queue = [...node.components]
    for (let usage = queue.shift(); usage; usage = queue.shift()) {
      // провайдер контекста DOM не рисует: его дети — дети этого узла
      if (isContext(usage.name, fromSource)) {
        if (usage.slot) {
          node.free = node.free || usage.slot.free
          node.slot = node.slot || usage.slot.slot
          for (const child of usage.slot.children)
            attachChild(node, cloneNode(child))
          queue.push(...usage.slot.components)
        }
        continue
      }
      // карта renders: библиотечный компонент с известным DOM-корнем —
      // прозрачный-с-тегом; className и children считаются доставленными
      if (renders[usage.name]) {
        const element: SkeletonNode = {
          tag: renders[usage.name],
          classes: [...(usage.classes ?? [])],
          children: [],
          components: [],
          free: false,
          openClasses: usage.open ?? false,
          slot: false,
        }
        if (usage.slot) {
          element.free = usage.slot.free
          for (const child of usage.slot.children)
            attachChild(element, cloneNode(child))
          for (const inner of usage.slot.components)
            element.components.push(inner)
        }
        inlineTransparent(element, fromSource)
        attachChild(node, element)
        continue
      }
      const entry = resolveUsageTarget(usage.name, fromSource)
      if (!entry || entry.styled) {
        if (!boundaries.find((u) => u.name === usage.name))
          boundaries.push(usage)
        continue
      }
      const sub = cloneNode(resolveComponent(entry))
      if (usage.slot)
        spliceSlot(sub, usage.slot, usage.name, entry.source, fromSource)
      if (sub.tag === '#fragment') {
        node.free = node.free || sub.free
        for (const boundary of sub.components)
          if (!boundaries.find((u) => u.name === boundary.name))
            boundaries.push(boundary)
        for (const child of sub.children) attachChild(node, child)
      } else {
        attachChild(node, sub)
      }
    }
    node.components = boundaries
    for (const child of node.children) inlineTransparent(child, fromSource)
  }

  /**
   * Класс-имя отдан обёртке: `<Resizer className='Island'>`. Класс лежит
   * на корне обёртки, наша разметка — в её {children}, а всё, что между, —
   * это её собственное дерево. Разворачиваем двумя путями:
   *
   *  - карта renders (`Link: 'a'`): обёртка библиотечная, но её корень
   *    известен — это `<a>` с нашими классами и нашей разметкой внутри.
   *    Тег известен;
   *  - обёртка из проекта: берём её скелет и вклеиваем в его слот нашу
   *    разметку. Тег остаётся неизвестным: он принадлежит обёртке (и часто
   *    приходит пропом `as`), поэтому в селектор идёт только `.Name`.
   *
   * Возвращает undefined там, где разворачивать нечего — обёртка
   * библиотечная и не в renders, разметки в ней не видно или у неё нет
   * {children}; тогда остаётся прежняя слепота.
   */
  const expandForward = (
    forwarded: Forward,
    entry: ProjectComponent
  ): { node: SkeletonNode; tagKnown: boolean } | undefined => {
    const tag = renders[forwarded.to]
    if (tag) {
      const node: SkeletonNode = {
        tag,
        classes: forwarded.classes.filter((c) => c !== entry.name),
        children: [],
        components: [],
        free: forwarded.content?.free ?? false,
        openClasses: forwarded.open,
        slot: false,
      }
      if (forwarded.content) {
        const content = cloneNode(forwarded.content)
        node.components = content.components
        for (const child of content.children) attachChild(node, child)
      }
      // содержимое — наше, и резолвится в НАШЕМ файле
      inlineTransparent(node, entry.source)
      return { node, tagKnown: true }
    }
    const target = resolveUsageTarget(forwarded.to, entry.source)
    if (!target) return undefined
    const root = cloneNode(resolveComponent(target))
    if (forwarded.content) {
      const content = cloneNode(forwarded.content)
      inlineTransparent(content, entry.source)
      if (!findSlot(root)) {
        console.warn(
          `warning: <${forwarded.to}> (${target.source}) renders no {children}, ` +
            `so the markup of ${entry.name} (${entry.source}) did not reach ` +
            `the skeleton — its rules will not be checked`
        )
        return undefined
      }
      spliceSlot(root, content, forwarded.to, target.source, entry.source)
    }
    // класс обёртки живёт в её собственной паре — здесь он только шумел бы
    // в покрытии
    root.classes = root.classes.filter((c) => c !== target.name)
    root.openClasses = root.openClasses || forwarded.open
    return { node: root, tagKnown: false }
  }

  const tagKnownOf = new Map<ProjectComponent, boolean>()

  const resolveComponent = (entry: ProjectComponent): SkeletonNode => {
    if (resolved.has(entry)) return resolved.get(entry)!
    if (resolving.has(entry)) {
      throw new Error(`Cycle of transparent subcomponents through ${entry.name}`)
    }
    resolving.add(entry)
    let root: SkeletonNode | undefined
    let tagKnown = entry.rootTagKnown
    const alternatives = entry.alternatives ?? []
    if (entry.forwarded) {
      const found = expandForward(entry.forwarded, entry)
      if (found) ({ node: root, tagKnown } = found)
    } else if (entry.root.unknownTree && alternatives.length) {
      // класс ушёл нескольким чужим компонентам: дерево знаем, только если
      // знаем каждого, иначе — прежняя слепота
      const found = alternatives.map((a) => expandForward(a, entry))
      if (found.every((f) => f)) {
        root = found[0]!.node
        tagKnown = found.every((f) => f!.tagKnown && f!.node.tag === root!.tag)
        for (const f of found.slice(1)) mergeNode(root, f!.node)
      }
    }
    if (!root) {
      root = cloneNode(entry.root)
      inlineTransparent(root, entry.source)
      // ветки того же места у элемента-корня: у каждой свой тег и своё
      // дерево. Неразвёрнутую ветку не видим, но тег корня она уже
      // не даёт утверждать
      if (!entry.root.unknownTree) {
        for (const a of alternatives) {
          const found = expandForward(a, entry)
          if (!found) {
            tagKnown = false
            continue
          }
          if (!found.tagKnown || found.node.tag !== root.tag) tagKnown = false
          mergeNode(root, found.node)
        }
      }
    }
    resolving.delete(entry)
    resolved.set(entry, root)
    tagKnownOf.set(entry, tagKnown)
    return root
  }

  const styled = components
    .filter((c) => c.styled)
    .map((c) => {
      const root = resolveComponent(c)
      return { ...c, root, rootTagKnown: tagKnownOf.get(c)! }
    })
  const transparent = components.filter((c) => !c.styled)
  if (cache) prune(cache.contexts, touchedTs)

  return { components, styled, transparent }
}
