// esm-styles v2 — продукт «жёлтая диагностика»: зрячий линтер.
// Чистая функция от снапшота проекта; зовут CLI (lint.ts) и watcher (watch.ts).
// Сверяет .styles.ts со скелетами разметки и говорит то, чего типы сказать
// не могут — потому что утверждения о разметке всегда звучат «насколько
// я её увидел», а такое место красным быть не должно:
//   - ключ-тег, которого в разметке нет (типы его пропускают);
//   - неоднозначный сокращённый путь;
//   - элемент или класс разметки, для которого нет стиля (покрытие);
//   - класс-тёзка CSS-свойства или тега (канон — квотированная форма);
//   - граница-компонент без единого стиля вообще;
//   - несовпадение имени экспорта с именем компонента.
//
// Одно исключение: на узлах, где разметка нам неизвестна (зона контента или
// нечитаемый className), tsc не ловит опечатку в ИМЕНИ CSS-свойства — там
// это держим мы, и держим красным: список свойств замкнут, сомнений нет.

import path from 'node:path'
import ts from 'typescript'
import { diskHost, type SourceHost } from './host.ts'
import { prune, type ParseCache } from './parse-cache.ts'
import type { Project, ProjectComponent } from './pipeline.ts'
import type { SkeletonNode } from './skeleton.ts'
import { splitList } from './nest-css.ts'
import {
  cssPropertyNames,
  cssPropertiesKnown,
  htmlTags,
} from './css-props.ts'

export type Warning = {
  /** путь для человека: относительно cwd */
  file: string
  /** абсолютный путь того файла, где стоит подчёркиваемый узел */
  fileName: string
  line: number
  col: number
  /** смещение и длина в файле — для редактора; в терминале не нужны */
  start: number
  length: number
  message: string
  /** по умолчанию предупреждение; error — то, что должно валить сборку */
  severity?: 'warning' | 'error'
}

/** Имя, законное как CSS-свойство: csstype, вендорный префикс, переменная. */
const isCssPropertyName = (key: string): boolean =>
  key.startsWith('--') || /^[A-Z]/.test(key) || cssPropertyNames.has(key)

/** Чем оказался ключ — то же знание, из которого растут селекторы.
 *  Отдаём наружу, чтобы редактор мог раскрасить ключи по смыслу. */
export type KeyKind = 'property' | 'class' | 'tag' | 'boundary' | 'special'

export type KeyToken = {
  fileName: string
  start: number
  length: number
  kind: KeyKind
}

export type LintOptions = {
  appRoot: string
  stylesDir: string
  /** база для относительных путей в выводе (по умолчанию cwd) */
  cwd?: string
  /** показывать и слабый сигнал покрытия — элементы без правил */
  all?: boolean
  /** откуда читать исходники; по умолчанию диск (в редакторе — буферы) */
  host?: SourceHost
  /** позвать на каждый разобранный ключ: обход и так знает, чем ключ
   *  оказался, а второй такой обход неминуемо разъехался бы с этим */
  onKey?: (token: KeyToken) => void
  /** разобранное прошлыми сборками: стиль с тем же текстом не разбирается */
  parseCache?: ParseCache
}

type Match = {
  node: SkeletonNode
  path: string[]
  /** узлы, через которые сокращение перепрыгнуло */
  skipped: SkeletonNode[]
}

/** Как называть корень в тексте сообщений: тегом, если он известен,
 *  иначе классом-именем компонента. */
/** Классы скелета лежат в camel-форме; в квотированном ключе автор волен
 *  написать kebab ('.search-page-size'), и это тот же класс. */
const camel = (name: string): string =>
  name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())

const rootLabel = (c: { name: string; root: SkeletonNode; rootTagKnown: boolean }): string =>
  c.rootTagKnown && c.root.tag ? c.root.tag : `.${c.name}`

/** Несёт ли место использования свой класс-имя: `<Link className="Link">`
 *  делает селектор `.Link` рабочим даже для чужого компонента. */
const carriesOwnClass = (node: SkeletonNode, name: string): boolean =>
  node.components.some(
    (u) => u.name === name && (u.open || u.classes?.includes(name))
  ) || node.children.some((child) => carriesOwnClass(child, name))

/** Используется ли компонент в этом поддереве (на самом узле или ниже). */
const usesComponent = (node: SkeletonNode, name: string): boolean =>
  node.components.some((u) => u.name === name) ||
  node.children.some((child) => usesComponent(child, name))

/** Потомки узла с данным тегом (любая глубина), с путями. */
const findDescendants = (
  node: SkeletonNode,
  tag: string,
  prefix: string[],
  results: Match[],
  chain: SkeletonNode[] = []
): void => {
  for (const child of node.children) {
    const childPath = [...prefix, child.tag]
    if (child.tag === tag) {
      results.push({ node: child, path: childPath, skipped: chain })
    }
    findDescendants(child, tag, childPath, results, [...chain, child])
  }
}

export const lintProject = (
  project: Project,
  opts: LintOptions
): Warning[] => {
  const cwd = opts.cwd ?? process.cwd()
  const host = opts.host ?? diskHost
  // Один и тот же литерал обходится по нескольку раз — по числу частей
  // комма-ключа, по числу совпадений сокращённого пути, по числу мест,
  // куда вклеен вынесенный фрагмент. Для жёлтого это правильно (претензия
  // относится к каждому месту), для раскраски — нет: токен на позиции один.
  const markedKeys = new Set<string>()
  const mark = opts.onKey
    ? (name: ts.Node, kind: KeyKind): void => {
        const start = name.getStart()
        const fileName = name.getSourceFile().fileName
        const at = `${fileName}:${start}`
        if (markedKeys.has(at)) return
        markedKeys.add(at)
        opts.onKey!({ fileName, start, length: name.getEnd() - start, kind })
      }
    : (): void => {}
  const skeletons = new Map(project.styled.map((c) => [c.name, c]))
  const warnings: Warning[] = []

  // Файл берём у самого узла, а не у того, кого линтуем: правило может
  // прийти из импортированного фрагмента, и подчёркивать надо там, где оно
  // написано. Переданный путь — запасной, для сообщений без узла.
  const warn = (
    fallback: string,
    node: ts.Node | undefined,
    message: string,
    severity: 'warning' | 'error' = 'warning'
  ) => {
    if (!node) {
      warnings.push({
        file: path.relative(cwd, fallback),
        fileName: fallback,
        line: 1,
        col: 1,
        start: 0,
        length: 0,
        message,
        severity,
      })
      return
    }
    const sf = node.getSourceFile()
    const start = node.getStart()
    const { line, character } = sf.getLineAndCharacterOfPosition(start)
    warnings.push({
      file: path.relative(cwd, sf.fileName),
      fileName: sf.fileName,
      line: line + 1,
      col: character + 1,
      start,
      length: node.getEnd() - start,
      message,
      severity,
    })
  }

  type Coverage = {
    nodes: Set<SkeletonNode>
    classes: Set<string> // `${путь}::${класс}`
  }
  const coverage = new Map<string, Coverage>()
  const styledExports = new Set<string>()

  const coverageOf = (name: string): Coverage => {
    if (!coverage.has(name)) {
      coverage.set(name, { nodes: new Set(), classes: new Set() })
    }
    return coverage.get(name)!
  }

  // --- разрешение ссылок на фрагменты ---------------------------------------
  // Значение стиля может быть не литералом, а ссылкой: shorthand (doc,),
  // идентификатор (sort: sort), доступ к свойству (...doc.h2) или spread.
  // Литерал ищем по константам файла и его именованным импортам —
  // иначе покрытие слепнет на вынесенных фрагментах.

  const sourceCache = new Map<string, ts.SourceFile | null>()
  const loadSource = (abs: string): ts.SourceFile | null => {
    if (!sourceCache.has(abs)) {
      const text = host.readFile(abs)
      let sf: ts.SourceFile | null = null
      if (text !== undefined) {
        // дерево стиля линтер только читает, поэтому его можно отдавать
        // из кэша как есть, без копии
        const hit = opts.parseCache?.styles.get(abs)
        sf = hit && hit.text === text
          ? hit.sf
          : ts.createSourceFile(abs, text, ts.ScriptTarget.Latest, true)
        if (opts.parseCache && sf !== hit?.sf) {
          opts.parseCache.styles.set(abs, { text, sf })
        }
      }
      sourceCache.set(abs, sf)
    }
    return sourceCache.get(abs)!
  }

  const unwrapExpr = (e: ts.Expression): ts.Expression =>
    ts.isSatisfiesExpression(e) ||
    ts.isAsExpression(e) ||
    ts.isParenthesizedExpression(e)
      ? unwrapExpr(e.expression)
      : e

  const constInFile = (
    sf: ts.SourceFile,
    name: string
  ): ts.Expression | undefined => {
    let found: ts.Expression | undefined
    sf.forEachChild((st) => {
      if (!ts.isVariableStatement(st)) return
      for (const d of st.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.name.text === name && d.initializer) {
          found = d.initializer
        }
      }
    })
    return found
  }

  /** Файл и экспортное имя, откуда импортирован идентификатор. */
  const importOf = (
    sf: ts.SourceFile,
    name: string
  ): { source: ts.SourceFile; exported: string } | undefined => {
    let spec: string | undefined
    let exported = name
    sf.forEachChild((st) => {
      if (!ts.isImportDeclaration(st) || !st.importClause) return
      if (!ts.isStringLiteral(st.moduleSpecifier)) return
      const nb = st.importClause.namedBindings
      if (nb && ts.isNamedImports(nb)) {
        for (const el of nb.elements) {
          if (el.name.text === name) {
            spec = st.moduleSpecifier.text
            exported = el.propertyName?.text ?? name
          }
        }
      }
      if (st.importClause.name?.text === name) spec = st.moduleSpecifier.text
    })
    if (!spec || !spec.startsWith('.')) return undefined
    const base = path.resolve(path.dirname(sf.fileName), spec)
    for (const abs of [base, `${base}.ts`]) {
      if (host.fileExists(abs)) {
        const source = loadSource(abs)
        if (source) return { source, exported }
      }
    }
    return undefined
  }

  const resolvingRefs = new Set<string>()

  /** Объектный литерал по выражению: литерал как есть; идентификатор — по
   *  константам и импортам его файла; a.b — свойство разрешённого литерала. */
  const literalOf = (
    expr: ts.Expression
  ): ts.ObjectLiteralExpression | undefined => {
    const e = unwrapExpr(expr)
    if (ts.isObjectLiteralExpression(e)) return e
    if (ts.isIdentifier(e)) {
      const sf = e.getSourceFile()
      const refKey = `${sf.fileName}::${e.text}`
      if (resolvingRefs.has(refKey)) return undefined
      resolvingRefs.add(refKey)
      try {
        const local = constInFile(sf, e.text)
        if (local) return literalOf(local)
        const imported = importOf(sf, e.text)
        const init = imported && constInFile(imported.source, imported.exported)
        return init ? literalOf(init) : undefined
      } finally {
        resolvingRefs.delete(refKey)
      }
    }
    if (ts.isPropertyAccessExpression(e)) {
      const base = literalOf(e.expression)
      if (!base) return undefined
      for (const p of base.properties) {
        if (!ts.isPropertyAssignment(p)) continue
        const n = ts.isStringLiteral(p.name) ? p.name.text : p.name.getText()
        if (n === e.name.text) return literalOf(p.initializer)
      }
      return undefined
    }
    return undefined
  }

  /** Узел без разметки: за явным комбинатором и в глобальных стилях
   *  элемент известен автору, а не нам. Проверяем только имена свойств. */
  const freeNode = (): SkeletonNode => ({
    tag: '',
    classes: [],
    children: [],
    components: [],
    free: true,
    openClasses: false,
    slot: false,
  })

  /**
   * loose — «типы здесь уже не точные». Так бывает за сокращённым прыжком
   * и за явным комбинатором: в env такой ключ ведёт к Free (свободному узлу),
   * а свободный узел не знает ИМЁН свойств — их держим мы, красным.
   * Флаг течёт вниз: под Free всё дерево свободное.
   */
  const walkStyle = (
    obj: ts.ObjectLiteralExpression,
    node: SkeletonNode,
    nodePath: string[],
    component: string,
    file: string,
    loose = false
  ): void => {
    const cov = coverageOf(component)
    cov.nodes.add(node)

    for (const prop of obj.properties) {
      let key: string
      let value: ts.ObjectLiteralExpression
      if (ts.isPropertyAssignment(prop)) {
        key = ts.isStringLiteral(prop.name)
          ? prop.name.text
          : prop.name.getText()
        const lit = literalOf(prop.initializer)
        if (!lit) {
          // скалярное значение — это CSS-свойство. Там, где разметка нам
          // неизвестна, типы имён свойств не проверяют: держим сами
          if (
            cssPropertiesKnown &&
            (loose || node.free || node.openClasses) &&
            !isCssPropertyName(key)
          ) {
            const init = prop.initializer
            const isPlainValue =
              ts.isStringLiteral(init) ||
              ts.isNumericLiteral(init) ||
              ts.isTemplateExpression(init) ||
              ts.isNoSubstitutionTemplateLiteral(init)
            if (isPlainValue) {
              warn(
                file,
                prop.name,
                `${component}: there is no CSS property "${key}" ` +
                  `(node without a precise type — tsc stays silent here)`,
                'error'
              )
            }
          }
          if (isCssPropertyName(key)) mark(prop.name, 'property')
          continue
        }
        value = lit
      } else if (ts.isShorthandPropertyAssignment(prop)) {
        key = prop.name.text
        const lit = literalOf(prop.name)
        if (!lit) continue
        value = lit
      } else if (ts.isSpreadAssignment(prop)) {
        // spread вклеивает фрагмент в текущий узел
        const lit = literalOf(prop.expression)
        if (lit) walkStyle(lit, node, nodePath, component, file, loose)
        continue
      } else {
        continue
      }

      // @keyframes/@property — не селекторы, внутрь не ходим
      if (key.startsWith('@keyframes') || key.startsWith('@property')) {
        mark(prop.name, 'special')
        continue
      }
      // остаток v1: '__x'/'_x' в v2 не значат ничего и компилируются
      // в бессмысленный селектор — молча пропускать нельзя
      if (/^_/.test(key)) {
        warn(
          file,
          prop.name,
          `${component}: "${key}" is v1 notation; in v2 going down is expressed ` +
            `by nesting, and a class is written under its own name`,
          'error'
        )
        continue
      }
      // служебные ключи — тот же узел
      if (/^[:@[]/.test(key)) {
        mark(prop.name, 'special')
        walkStyle(value, node, nodePath, component, file, loose)
        continue
      }
      // явный комбинатор ('> x', ' .x', '+ x', '~ x'): куда он ведёт, знает
      // автор, а не скелет — в типах это Free. Структуру не проверяем,
      // имена свойств внутри проверяем
      if (/^[>+~\s]/.test(key)) {
        mark(prop.name, 'special')
        walkStyle(value, freeNode(), nodePath, component, file, true)
        continue
      }
      // '.класс-тёзка-тега' — класс текущего узла
      if (key.startsWith('.')) {
        mark(prop.name, 'class')
        const cls = key.slice(1)
        cov.classes.add(`${nodePath.join(' > ')}::${cls}`)
        // Голый класс, которого нет в разметке, краснеет у tsc: в типах узла
        // он просто неизвестный ключ. Квотированный — не краснеет: '.x' для
        // типов обычный спец-ключ, и место ему не проверяет никто. А именно
        // в квотированную форму мы и отправляем, когда имя класса совпадает
        // с тегом или свойством, — то есть каноническая форма оказывается
        // непроверяемой, если промолчать здесь.
        if (
          !loose &&
          !node.free &&
          !node.unknownTree &&
          !node.openClasses &&
          !node.classes.includes(cls) &&
          !node.classes.includes(camel(cls))
        ) {
          warn(
            file,
            prop.name,
            `${component}: the class "${cls}" is not on ` +
              `${nodePath.join(' > ')} in the markup, so "${key}" will ` +
              `match nothing`
          )
        }
        walkStyle(value, node, nodePath, component, file, loose)
        continue
      }
      // класс текущего узла (в т.ч. на элементе зоны контента). Имя тега —
      // всегда тег, как и у компилятора: класс-тёзку тега пишут с точкой.
      // Тёзке свойства голый ключ прощаем (значение-объект свойством быть
      // не может), но канон — тоже с точкой
      if (!htmlTags.has(key) && node.classes.includes(key)) {
        mark(prop.name, 'class')
        cov.classes.add(`${nodePath.join(' > ')}::${key}`)
        if (cssPropertyNames.has(key)) {
          warn(
            file,
            prop.name,
            `${component}: "${key}" is a class that shares its name with ` +
              `a CSS property; the canonical form is "'.${key}'", otherwise ` +
              `it reads ambiguously`
          )
        }
        walkStyle(value, node, nodePath, component, file, loose)
        continue
      }
      // дальше — ключи-селекторы вглубь. В зоне контента разметки нет:
      // про ключи молчим, но идём внутрь — там надо проверять имена свойств
      // (типы в свободном узле их не знают)
      if (node.free) {
        mark(prop.name, htmlTags.has(key) ? 'tag' : 'class')
        walkStyle(value, node, nodePath, component, file, loose)
        continue
      }
      // картезиана запятых: типы пропускают любой комма-ключ по образцу,
      // состав частей — наша забота
      // запятые внутри скобок (':is(h1, h2)') — часть селектора, не список
      const parts = splitList(key)
      if (parts.length > 1) {
        for (const part of parts) {
          if (!htmlTags.has(part) && node.classes.includes(part)) {
            cov.classes.add(`${nodePath.join(' > ')}::${part}`)
            walkStyle(value, node, nodePath, component, file, loose)
            continue
          }
          if (/^[A-Z]/.test(part)) continue
          const partChild = node.children.find((c) => c.tag === part)
          if (partChild) {
            walkStyle(value, partChild, [...nodePath, part], component, file, loose)
            continue
          }
          const partMatches: Match[] = []
          findDescendants(node, part, nodePath, partMatches)
          if (!partMatches.length) {
            if (node.unknownTree) continue
            warn(
              file,
              prop.name,
              `${component}: in "${key}" the part "${part}" is not found ` +
                `in the markup (types do not check comma keys — that is on me)`
            )
            continue
          }
          if (partMatches.length > 1) {
            warn(
              file,
              prop.name,
              `${component}: ambiguous path "${part}" in "${key}" — ` +
                `it matches ${partMatches
                  .map((m) => m.path.join(' > '))
                  .join(' and ')}; disambiguate with an intermediate tag`
            )
          }
          for (const m of partMatches) {
            for (const skipped of m.skipped) cov.nodes.add(skipped)
            walkStyle(value, m.node, m.path, component, file, true)
          }
        }
        continue
      }
      // граница компонента: позиционирование, внутрь не идём. Но сказать,
      // что такого компонента в разметке нет, можем только мы: типы держат
      // все PascalCase-ключи, а компилятор выпустит потомковый селектор
      if (/^[A-Z]/.test(key)) {
        mark(prop.name, 'boundary')
        // Компонент здесь есть, но границей стилей он не является: своей пары
        // у него нет, и класс-имя на свой корень он не ставит. Селектор
        // `.Name` выпустится и не совпадёт ни с чем — молча. Так на сайте
        // умерли все правила для react-router'овского <Link>.
        if (
          !node.unknownTree &&
          usesComponent(node, key) &&
          !skeletons.has(key) &&
          !carriesOwnClass(node, key)
        ) {
          warn(
            file,
            prop.name,
            `${component}: "${key}" is used here but is not a style boundary — ` +
              `it has no pair of its own and does not put the class "${key}" ` +
              `on its root, so the selector ".${key}" will match nothing. ` +
              `Give it a pair, pass className="${key}" where it is used, or — ` +
              `for a library component with a known DOM root — declare it in ` +
              `the config: renders: { ${key}: 'a' }`
          )
        }
        if (!node.unknownTree && !usesComponent(node, key)) {
          warn(
            file,
            prop.name,
            `${component}: the component "${key}" is not in the markup of ` +
              `${nodePath.join(' > ')} — the rule will compile as a descendant ` +
              `selector and will most likely match nothing`
          )
        }
        continue
      }
      // прямой ребёнок
      const child = node.children.find((c) => c.tag === key)
      if (child) {
        mark(prop.name, 'tag')
        walkStyle(value, child, [...nodePath, key], component, file, loose)
        continue
      }
      // сокращённый путь
      const matches: Match[] = []
      findDescendants(node, key, nodePath, matches)
      if (matches.length > 1) {
        warn(
          file,
          prop.name,
          `${component}: ambiguous path "${key}" — it matches ${matches
            .map((m) => m.path.join(' > '))
            .join(' and ')}; disambiguate with an intermediate tag`
        )
      }
      if (matches.length) mark(prop.name, 'tag')
      for (const match of matches) {
        // промежуточные узлы сокращения не забыты, а сознательно пропущены
        for (const skipped of match.skipped) cov.nodes.add(skipped)
        // за прыжком типы уже свободные: в env туда ведёт хвост AnyTag
        walkStyle(value, match.node, match.path, component, file, true)
      }
      if (!matches.length) {
        // Красим по тому же правилу, по которому компилятор строит селектор:
        // тег — элемент, остальное — класс. Даже если в разметке этого нет,
        // ключ написан именно с таким смыслом, и цвет должен об этом говорить
        mark(prop.name, htmlTags.has(key) ? 'tag' : 'class')
        // тег типы пропускают общим хвостом — сказать про него можем только мы;
        // класс на закрытом узле уже покраснел у tsc, на открытом — законен
        if (htmlTags.has(key) && !node.unknownTree) {
          warn(
            file,
            prop.name,
            `${component}: "${key}" is not in the markup of ` +
              `${nodePath.join(' > ')} — the rule will compile as a direct ` +
              `child and will most likely match nothing` +
              (node.classes.includes(key)
                ? `; the element carries the class "${key}" — a class named ` +
                  `like a tag is written "'.${key}'"`
                : '')
          )
        } else if (node.openClasses) {
          // класс, которого мы не видим: элемент тот же, поэтому идём внутрь
          // по тому же узлу — иначе опечатки в свойствах внутри потеряются
          walkStyle(value, node, nodePath, component, file)
        }
      }
    }
  }

  // Класс, написанный в разметке camelCase'ом, до CSS не доживает: компилятор
  // приводит имена к kebab-case (`isLoading` → `.is-loading`), а в DOM
  // остаётся то, что написано. Объектной формы `cl` это не касается — там
  // ту же kebab-форму ставит сам `cl`; речь о строковых литералах.
  const kebab = (name: string): string =>
    /^[A-Z]/.test(name)
      ? name
      : name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

  const checkLiteralClasses = (
    component: ProjectComponent,
    node: SkeletonNode,
    file: string
  ): void => {
    for (const written of node.literalClasses ?? []) {
      if (kebab(written) === written) continue
      warn(
        file,
        undefined,
        `${component.name}: the class "${written}" is written in the markup ` +
          `as it is, but in CSS it becomes ".${kebab(written)}" — the rule ` +
          `will not match. Write "${kebab(written)}" in the markup, or pass ` +
          `the class through the object form of cl`,
        'error'
      )
    }
    for (const child of node.children) checkLiteralClasses(component, child, file)
  }
  for (const component of project.styled) {
    checkLiteralClasses(
      component,
      component.root,
      path.join(opts.appRoot, component.source)
    )
  }

  const styleFiles = host
    .listFiles(opts.stylesDir, ['.styles.ts'])
    .filter((f) => !f.includes('node_modules'))
    .sort()

  const sources = styleFiles
    .map((rel) => {
      const abs = path.join(opts.stylesDir, rel)
      return { abs, sf: loadSource(abs) }
    })
    .filter((s): s is { abs: string; sf: ts.SourceFile } => !!s.sf)

  // --- предпроход: классы, которые стилизованы глобально ---------------------
  // Утилитарный класс на чужой разметке живёт в GlobalStyle ('.Button', '.pill').
  // Без этого знания покрытие считает такой класс забытым, хотя правило есть.

  const kebabToCamel = (s: string): string =>
    s.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())

  const globallyStyled = new Set<string>()
  const collectGlobalClasses = (obj: ts.ObjectLiteralExpression): void => {
    for (const prop of obj.properties) {
      if (!ts.isPropertyAssignment(prop)) continue
      const key = ts.isStringLiteral(prop.name)
        ? prop.name.text
        : prop.name.getText()
      for (const m of key.matchAll(/\.([A-Za-z][\w-]*)/g)) {
        globallyStyled.add(kebabToCamel(m[1]))
      }
      if (ts.isObjectLiteralExpression(prop.initializer)) {
        collectGlobalClasses(prop.initializer)
      }
    }
  }

  for (const { sf } of sources) {
    sf.forEachChild((statement) => {
      if (!ts.isVariableStatement(statement)) return
      for (const decl of statement.declarationList.declarations) {
        if (!decl.initializer || !ts.isSatisfiesExpression(decl.initializer)) {
          continue
        }
        if (decl.initializer.type.getText() !== 'GlobalStyle') continue
        const obj = decl.initializer.expression
        if (ts.isObjectLiteralExpression(obj)) collectGlobalClasses(obj)
      }
    })
  }

  for (const { abs, sf } of sources) {
    sf.forEachChild((statement) => {
      if (!ts.isVariableStatement(statement)) return
      for (const decl of statement.declarationList.declarations) {
        if (!decl.initializer || !ts.isIdentifier(decl.name)) continue
        if (!ts.isSatisfiesExpression(decl.initializer)) continue

        const typeText = decl.initializer.type.getText()

        // Глобальные стили пишутся о чужой разметке: скелета нет, структуру
        // проверять не по чему. Но GlobalStyle — свободный узел, и имена
        // свойств в нём tsc не знает: слой 1 держим мы.
        if (typeText === 'GlobalStyle') {
          const obj = decl.initializer.expression
          if (ts.isObjectLiteralExpression(obj)) {
            walkStyle(obj, freeNode(), [decl.name.text], decl.name.text, abs, true)
          }
          continue
        }

        const match = typeText.match(/^StyleOf<\s*Markup\.(\w+)\s*>$/)
        if (!match) continue

        const componentName = match[1]
        const skeleton = skeletons.get(componentName)
        if (!skeleton) {
          // tsc тут уже красный, но его «нет члена Markup.X» не объясняет
          // главного: сборка эту пару молча пропустит, CSS не будет. Причина
          // бывает двух сортов — корень есть, но без класса-имени
          // (прозрачный компонент), или корня не видно вовсе
          const transparent = project.transparent.some(
            (c) => c.name === componentName
          )
          warn(
            abs,
            decl.initializer.type,
            transparent
              ? `${componentName}: no element of its markup carries the class ` +
                  `"${componentName}", so the component is transparent and this ` +
                  `pair compiles to nothing — put the class on its root`
              : `${componentName}: no markup found for this pair, so it compiles ` +
                  `to nothing — either there is no such component, or its root ` +
                  `is not visible (returned from a call, for example)`
          )
          continue
        }
        styledExports.add(componentName)

        if (decl.name.text !== componentName) {
          warn(
            abs,
            decl.name,
            `the export "${decl.name.text}" styles ${componentName} — ` +
              `the names must match`
          )
        }

        const obj = decl.initializer.expression
        if (!ts.isObjectLiteralExpression(obj)) continue

        // экспорт — сам корневой узел, отдельной вершины с тегом корня нет
        walkStyle(
          obj,
          skeleton.root,
          [rootLabel(skeleton)],
          componentName,
          abs
        )

        // Покрытие — два разных сигнала, и путать их значит тонуть в шуме:
        //   класс без единого правила — почти всегда разъезд: проп жив,
        //     а стиль удалён или переименован. Это стоит сказать вслух;
        //   элемент без правил — сплошь и рядом норма: в разметке полно
        //     служебных обёрток и вложенных элементов, которым стили
        //     не нужны. К тому же переименование элемента и так ловится
        //     отдельным жёлтым («ключа нет в разметке»), так что сигнал
        //     ещё и дублирующий. Показываем только по запросу (--all).
        const cov = coverageOf(componentName)
        const missingClasses: string[] = []
        const missingNodes: string[] = []
        const inspect = (node: SkeletonNode, nodePath: string[]): void => {
          if (!cov.nodes.has(node)) missingNodes.push(nodePath.join(' > '))
          for (const cls of node.classes) {
            if (globallyStyled.has(cls)) continue // утилитарный класс
            if (!cov.classes.has(`${nodePath.join(' > ')}::${cls}`)) {
              missingClasses.push(`${nodePath.join(' > ')}.${cls}`)
            }
          }
          if (node.free) return // внутри зоны контента разметки нет
          for (const child of node.children) {
            inspect(child, [...nodePath, child.tag])
          }
        }
        inspect(skeleton.root, [rootLabel(skeleton)])

        const missing = opts.all
          ? [...missingClasses, ...missingNodes]
          : missingClasses
        if (missing.length) {
          const shown = missing.slice(0, 8)
          const rest = missing.length - shown.length
          warn(
            abs,
            decl.name,
            `${componentName}: unstyled: ${shown.join(', ')}` +
              (rest ? ` and ${rest} more` : '') +
              (!opts.all && missingNodes.length
                ? `; plus ${missingNodes.length} ${
                    missingNodes.length === 1 ? 'element' : 'elements'
                  } without rules (that is normal — see them with "lint --all")`
                : '')
          )
        }
      }
    })
  }

  // границы без стилей вообще
  for (const component of project.styled) {
    if (!styledExports.has(component.name)) {
      const abs = path.join(opts.appRoot, component.source)
      warnings.push({
        file: path.relative(cwd, abs),
        fileName: abs,
        line: 1,
        col: 1,
        start: 0,
        length: 0,
        message: `${component.name}: boundary component without a single style`,
      })
    }
  }

  if (opts.parseCache) {
    prune(opts.parseCache.styles, new Set(sourceCache.keys()))
  }
  return warnings
}

export const formatWarnings = (warnings: Warning[]): string => {
  if (!warnings.length) return 'lint: no warnings'
  const errors = warnings.filter((w) => w.severity === 'error').length
  const counts = [
    errors ? `errors — ${errors}` : '',
    warnings.length - errors ? `warnings — ${warnings.length - errors}` : '',
  ].filter(Boolean)
  return (
    warnings
      .map(
        (w) =>
          `${w.file}:${w.line}:${w.col} — ` +
          `${w.severity === 'error' ? 'error: ' : ''}${w.message}`
      )
      .join('\n') + `\n\nlint: ${counts.join(', ')}`
  )
}
