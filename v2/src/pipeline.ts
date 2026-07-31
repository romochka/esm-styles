// esm-styles v2 — общий конвейер: сбор скелетов проекта.
// Используется генератором (gen.ts) и линтером (lint.ts): оба смотрят
// на одну и ту же зрячую картину разметки.

import path from 'node:path'
import ts from 'typescript'
import { extractComponents, extractImports, mergeNode } from './skeleton.ts'
import { diskHost, type SourceHost } from './host.ts'
import type {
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
  host: SourceHost = diskHost
): Project => {
  const tsxFiles = host
    .listFiles(appRoot, ['.tsx'])
    .filter((f) => !f.includes('node_modules') && !f.startsWith('.'))
    .sort()

  const components: ProjectComponent[] = []
  const importsBySource = new Map<string, Map<string, string>>()
  for (const rel of tsxFiles) {
    const abs = path.join(appRoot, rel)
    const text = host.readFile(abs)
    if (text === undefined) continue
    for (const skeleton of extractComponents(abs, text)) {
      components.push({ ...skeleton, source: rel })
    }
    importsBySource.set(rel, extractImports(abs, text))
  }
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

  /** Файл проекта, на который указывает импорт (относительный или алиасный). */
  const resolveImportSource = (
    fromSource: string,
    spec: string
  ): string | undefined => {
    let raw: string | undefined
    if (spec.startsWith('.')) {
      raw = path.join(path.dirname(fromSource), spec)
    } else {
      const alias = aliases.find((a) => spec.startsWith(a.prefix))
      if (alias) raw = path.join(alias.target, spec.slice(alias.prefix.length))
    }
    if (!raw) return undefined
    const base = path.normalize(raw)
    const variants = [
      base,
      `${base}.tsx`,
      path.join(base, 'index.tsx'),
      base.replace(/\.(js|jsx|ts)$/, '.tsx'),
    ]
    return variants.find((v) => fileSet.has(v))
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
  const spliceSlot = (sub: SkeletonNode, content: SkeletonNode): void => {
    const target = findSlot(sub)
    if (!target) {
      console.warn(
        `warning: the transparent component has no {children} slot, ` +
          `so the children passed to it did not reach the skeleton`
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
    for (const usage of node.components) {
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
      if (usage.slot) spliceSlot(sub, usage.slot)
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

  const resolveComponent = (entry: ProjectComponent): SkeletonNode => {
    if (resolved.has(entry)) return resolved.get(entry)!
    if (resolving.has(entry)) {
      throw new Error(`Cycle of transparent subcomponents through ${entry.name}`)
    }
    resolving.add(entry)
    const root = cloneNode(entry.root)
    inlineTransparent(root, entry.source)
    resolving.delete(entry)
    resolved.set(entry, root)
    return root
  }

  const styled = components
    .filter((c) => c.styled)
    .map((c) => ({ ...c, root: resolveComponent(c) }))
  const transparent = components.filter((c) => !c.styled)

  return { components, styled, transparent }
}
