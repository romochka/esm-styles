// esm-styles v2 — зрячий мигратор v1 → v2.
// Работает текстовыми правками поверх TS AST (стили НЕ исполняются:
// $theme.x должен остаться $theme.x, а не схлопнуться в строку).
//
// Автоматически:
//   - убирает импорты $-справочников ($theme, $device, …);
//   - $x.y.var → $x.y;
//   - '_x' → '.x' (класс на текущем элементе);
//   - '> a', '> a > b' → вложенные ключи;
//   - '> .x' и '__x' → вклейка по скелету: ищет носителя класса
//     в разметке и переписывает в hostTag: { x: {…} };
//   - оборачивает export корневым тегом и подписывает satisfies.
// Что не смог — оставляет как есть и докладывает (красное у tsc
// после миграции — это план ручной работы, а не провал).

import ts from 'typescript'
import type { SkeletonNode } from './skeleton.ts'
import { classKey, htmlTags } from './css-props.ts'

/** Ключ «класс-потомок» для места, где точный путь не построить:
 *  явный комбинатор, как '> x' и '+ x'. camelCase → kebab, PascalCase
 *  остаётся как есть (так же, как их пишет компилятор). */
const descendantKey = (cls: string): string =>
  `' .${
    /^[A-Z]/.test(cls) ? cls : cls.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
  }'`

export type MigrateResult = {
  output: string
  notes: string[]
}

type Edit = { start: number; end: number; text: string }

const applyEdits = (source: string, edits: Edit[]): string => {
  const sorted = [...edits].sort((a, b) => b.start - a.start)
  let out = source
  for (const e of sorted) out = out.slice(0, e.start) + e.text + out.slice(e.end)
  return out
}

const keyOf = (name: ts.PropertyName): string | undefined => {
  if (ts.isIdentifier(name)) return name.text
  if (ts.isStringLiteral(name)) return name.text
  return undefined
}

type ClassHost = { node: SkeletonNode; path: string[] }

/** Потомки узла с данным классом (сам узел не считается), с путями тегов. */
const findClassHosts = (
  node: SkeletonNode,
  cls: string,
  results: ClassHost[],
  prefix: string[] = []
): void => {
  for (const child of node.children) {
    const path = [...prefix, child.tag]
    if (child.classes.includes(cls)) results.push({ node: child, path })
    findClassHosts(child, cls, results, path)
  }
}

/** Потомки узла с данным тегом (сокращённые пути v2). */
const findTagDescendants = (
  node: SkeletonNode,
  tag: string,
  results: SkeletonNode[]
): void => {
  for (const child of node.children) {
    if (child.tag === tag) results.push(child)
    findTagDescendants(child, tag, results)
  }
}

export const migrateSource = (
  source: string,
  fileName: string,
  skeletons: Map<string, SkeletonNode>
): MigrateResult => {
  const sf = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  )
  const edits: Edit[] = []
  const notes: string[] = []

  const note = (node: ts.Node, message: string): void => {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart())
    notes.push(`${fileName}:${line + 1} — ${message}`)
  }

  // --- импорты $-справочников и .var -----------------------------------------

  sf.forEachChild((statement) => {
    if (!ts.isImportDeclaration(statement)) return
    const spec = statement.moduleSpecifier.getText().slice(1, -1)
    if (/\$[\w-]+(\.mjs|\.ts)?$/.test(spec)) {
      edits.push({ start: statement.getFullStart(), end: statement.end, text: '' })
    }
  })

  const stripVar = (node: ts.Node): void => {
    if (
      ts.isPropertyAccessExpression(node) &&
      node.name.text === 'var' &&
      /^\$/.test(node.expression.getText().split('.')[0])
    ) {
      edits.push({ start: node.getStart(), end: node.end, text: node.expression.getText() })
      return
    }
    node.forEachChild(stripVar)
  }
  stripVar(sf)

  // --- обход объекта стилей вдоль скелета -------------------------------------

  /** Заменяет ключ свойства на путь: prop 'x' → path[0]: { path[1]: … VALUE … }. */
  const replaceKeyWithPath = (prop: ts.PropertyAssignment, path: string[]): void => {
    edits.push({ start: prop.name.getStart(), end: prop.name.end, text: path[0] })
    if (path.length > 1) {
      const opens = path.slice(1).map((k) => `{ ${k}: `).join('')
      edits.push({ start: prop.initializer.getStart(), end: prop.initializer.getStart(), text: opens })
      edits.push({ start: prop.initializer.end, end: prop.initializer.end, text: ' }'.repeat(path.length - 1) })
    }
  }

  /** Разрешает сегмент ('a' | '.x') от узла; undefined — не нашли. */
  const resolveSegment = (
    node: SkeletonNode,
    segment: string
  ): { path: string[]; node: SkeletonNode | null } | undefined => {
    if (segment.startsWith('.')) {
      const hosts: ClassHost[] = []
      findClassHosts(node, segment.slice(1), hosts)
      if (hosts.length !== 1) return undefined
      return {
        path: [...hosts[0].path, classKey(segment.slice(1))],
        node: hosts[0].node,
      }
    }
    const direct = node.children.find((c) => c.tag === segment)
    if (direct) return { path: [segment], node: direct }
    return undefined
  }

  const walkObject = (obj: ts.ObjectLiteralExpression, node: SkeletonNode | null): void => {
    // занятые ключи: исходные + уже произведённые трансформациями —
    // дубликат ключа в объекте JS молча съел бы предыдущий блок
    const taken = new Set(
      obj.properties
        .map((p) => (ts.isPropertyAssignment(p) ? keyOf(p.name) : undefined))
        .filter(Boolean)
    )

    for (const prop of obj.properties) {
      if (!ts.isPropertyAssignment(prop)) continue
      const key = keyOf(prop.name)
      const value = prop.initializer
      if (key === undefined) continue
      const inner = ts.isObjectLiteralExpression(value) ? value : undefined

      // '__x' → вклейка по скелету, а если не вышло — явный потомок.
      // «Не вышло» бывает по-разному, но перевод всегда есть: '__x' значил
      // «класс x где-то внутри», и это ровно ' .x'. Ронять такое в заметки
      // нельзя: получится молчащий стиль вместо рабочего.
      if (key.startsWith('__')) {
        const cls = key.slice(2)
        const fallback = (reason: string): void => {
          edits.push({
            start: prop.name.getStart(),
            end: prop.name.end,
            text: descendantKey(cls),
          })
          note(prop, `"${key}" → "${descendantKey(cls)}": ${reason}`)
          if (inner) walkObject(inner, null)
        }
        if (!node) {
          fallback('the markup of this place is unknown')
          continue
        }
        const hosts: ClassHost[] = []
        findClassHosts(node, cls, hosts)
        if (hosts.length === 1 && !taken.has(hosts[0].path[0])) {
          taken.add(hosts[0].path[0])
          replaceKeyWithPath(prop, [...hosts[0].path, classKey(cls)])
          if (inner) walkObject(inner, hosts[0].node)
          continue
        }
        fallback(
          hosts.length === 0
            ? 'no carrier of the class is in the markup — check whether it is still alive'
            : hosts.length > 1
              ? `there are several carriers (${hosts
                  .map((h) => h.path.join(' > '))
                  .join('; ')}) — narrow the path down if you need only one`
              : `the key "${hosts[0].path[0]}" is already taken — specify the path by hand`
        )
        continue
      }

      // '_x' → '.x'
      if (key.startsWith('_')) {
        edits.push({ start: prop.name.getStart(), end: prop.name.end, text: `'.${key.slice(1)}'` })
        if (inner) walkObject(inner, node)
        continue
      }

      // '> a', '> a > b', '> .x' → вложенные ключи
      if (key.startsWith('>')) {
        const segments = key.split('>').map((s) => s.trim()).filter(Boolean)
        let current: SkeletonNode | null = node
        const path: string[] = []
        let ok = current !== null
        for (const segment of segments) {
          if (!current) { ok = false; break }
          const resolved = resolveSegment(current, segment)
          if (!resolved) { ok = false; break }
          path.push(...resolved.path)
          current = resolved.node
        }
        if (ok && path.length && !taken.has(path[0])) {
          taken.add(path[0])
          replaceKeyWithPath(prop, path)
          if (inner) walkObject(inner, current)
        } else {
          if (node) {
            note(
              prop,
              ok && path.length
                ? `"${key}": the key "${path[0]}" is already taken in the object — merge them by hand`
                : `"${key}": could not lay it out over the markup — do it by hand`
            )
          }
          if (inner) walkObject(inner, null)
        }
        continue
      }

      // класс текущего узла, тёзка CSS-свойства или тега → '.x'
      if (
        node &&
        node.classes.includes(key) &&
        classKey(key) !== key &&
        inner
      ) {
        edits.push({ start: prop.name.getStart(), end: prop.name.end, text: `'.${key}'` })
        walkObject(inner, node)
        continue
      }

      // служебные и прочие ключи — вглубь с уточнением контекста
      if (inner) {
        if (/^[:@[+~]/.test(key) || key.startsWith('.')) {
          walkObject(inner, node)
        } else if (node) {
          const child = node.children.find((c) => c.tag === key)
          if (child) walkObject(inner, child)
          else if (node.classes.includes(key)) walkObject(inner, node)
          else if (htmlTags.has(key)) {
            // сокращённый путь по тегу (v2 разрешает пропуск уровней)
            const matches: SkeletonNode[] = []
            findTagDescendants(node, key, matches)
            walkObject(inner, matches.length === 1 ? matches[0] : null)
          } else {
            const hosts: ClassHost[] = []
            findClassHosts(node, key, hosts)
            walkObject(inner, hosts.length === 1 ? hosts[0].node : null)
          }
        } else {
          walkObject(inner, null)
        }
      }
    }
  }

  // --- экспорты: подпись satisfies -------------------------------------------
  // Обёртки корневым тегом в v2 нет: экспорт и есть корневой узел, тег корня
  // компилятор знает из разметки.

  sf.forEachChild((statement) => {
    if (!ts.isVariableStatement(statement)) return
    const isExport = statement.modifiers?.some(
      (m) => m.kind === ts.SyntaxKind.ExportKeyword
    )
    if (!isExport) return
    for (const decl of statement.declarationList.declarations) {
      if (!ts.isIdentifier(decl.name) || !decl.initializer) continue
      if (!ts.isObjectLiteralExpression(decl.initializer)) {
        note(decl, `the export "${decl.name.text}" is not an object (a factory?) — do it by hand`)
        continue
      }
      const skeleton = skeletons.get(decl.name.text)
      if (!skeleton) {
        note(decl, `the export "${decl.name.text}": component not found — global styles or a floor?`)
        walkObject(decl.initializer, null)
        continue
      }
      const obj = decl.initializer
      edits.push({
        start: obj.end,
        end: obj.end,
        text: ` satisfies StyleOf<Markup.${decl.name.text}>`,
      })
      walkObject(obj, skeleton)
    }
  })

  let output = applyEdits(source, edits)
  output = output.replace(/^\n+/, '')
  return { output, notes }
}
