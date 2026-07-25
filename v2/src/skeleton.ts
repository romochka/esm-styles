// esm-styles v2 — экстрактор скелетов разметки.
// Читает .tsx и строит дерево элементов каждого PascalCase-компонента:
// теги, классы (camelCase), границы дочерних компонентов, зоны {children}.

import ts from 'typescript'

/** Использование компонента в разметке; slot — JSX-дети места использования
 *  ('#slot'-псевдоузел), classes — className места использования
 *  (нужны для прозрачных обёрток и карты renders). */
export type ComponentUsage = {
  name: string
  slot?: SkeletonNode
  classes?: string[]
  /** className места использования не сводится к литералам */
  open?: boolean
}

export type SkeletonNode = {
  tag: string
  classes: string[]
  children: SkeletonNode[]
  components: ComponentUsage[]
  /** зона контента (dangerouslySetInnerHTML / data-content):
   *  внутренняя разметка неизвестна, ключи не проверяются по скелету */
  free: boolean
  /** className содержит выражение, не сводимое к литералам (cl('Island', route)):
   *  список классов ЭТОГО элемента неизвестен — узел открыт по классам.
   *  Дети остаются строгими: слепота локальна. */
  openClasses: boolean
  /** элемент, в который рендерятся {children} владельца */
  slot: boolean
}

export type ComponentSkeleton = {
  name: string
  /** tag === '#fragment', если корень — React.Fragment */
  root: SkeletonNode
  /** корень несёт одноимённый PascalCase-класс → граница стилей;
   *  иначе компонент прозрачен и вклеивается в скелет владельца */
  styled: boolean
}

const kebabToCamel = (s: string): string =>
  s.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())

/** Обрывки шаблонов (`${a}-to-${b}` даёт '-to-') — не классы. */
const isClassWord = (c: string): boolean => /^[A-Za-z][A-Za-z0-9-]*$/.test(c)

const words = (text: string): string[] => text.split(/\s+/).filter(Boolean)

/** Результат разбора className: что прочлось и всё ли прочлось. */
export type ClassRead = { words: string[]; open: boolean }

/** Инициализатор переменной с таким именем в файле (классы часто собирают
 *  в const перед return). */
const constInitializer = (
  sf: ts.SourceFile,
  name: string
): ts.Expression | undefined => {
  let found: ts.Expression | undefined
  const search = (node: ts.Node): void => {
    if (found) return
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === name &&
      node.initializer
    ) {
      found = node.initializer
      return
    }
    node.forEachChild(search)
  }
  search(sf)
  return found
}

/**
 * Структурный разбор className: собирает классы-литералы и честно отмечает
 * `open` — в выражении есть то, что статически не развернуть (переменная,
 * доступ к свойству, вычисляемый ключ). Разбор обязан быть точным в обе
 * стороны: лишний `open` съедает строгость целого узла, пропущенный — даёт
 * красное на законном коде. Поэтому условия (`cond ? … : …`, `cond && …`)
 * не читаются как источники классов, а имена методов-цепочек — пропускаются.
 */
const readClassExpr = (
  node: ts.Node,
  out: ClassRead,
  seen: Set<string>
): void => {
  if (ts.isJsxExpression(node)) {
    if (node.expression) readClassExpr(node.expression, out, seen)
    return
  }
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isNonNullExpression(node) ||
    ts.isSpreadElement(node)
  ) {
    readClassExpr(node.expression, out, seen)
    return
  }
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    out.words.push(...words(node.text))
    return
  }
  if (ts.isTemplateExpression(node)) {
    out.words.push(...words(node.head.text))
    for (const span of node.templateSpans) {
      readClassExpr(span.expression, out, seen)
      out.words.push(...words(span.literal.text))
    }
    return
  }
  // объектная форма cl/clsx: { active: cond } — имена свойств и есть классы
  if (ts.isObjectLiteralExpression(node)) {
    for (const p of node.properties) {
      if (
        (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) &&
        (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name))
      ) {
        out.words.push(...words(p.name.text))
        continue
      }
      out.open = true // вычисляемый ключ, spread, метод
    }
    return
  }
  if (ts.isArrayLiteralExpression(node)) {
    for (const el of node.elements) readClassExpr(el, out, seen)
    return
  }
  if (ts.isConditionalExpression(node)) {
    readClassExpr(node.whenTrue, out, seen)
    readClassExpr(node.whenFalse, out, seen)
    return
  }
  if (ts.isBinaryExpression(node)) {
    const kind = node.operatorToken.kind
    if (kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      readClassExpr(node.right, out, seen) // слева условие
      return
    }
    if (
      kind === ts.SyntaxKind.BarBarToken ||
      kind === ts.SyntaxKind.QuestionQuestionToken ||
      kind === ts.SyntaxKind.PlusToken
    ) {
      readClassExpr(node.left, out, seen)
      readClassExpr(node.right, out, seen)
      return
    }
    out.open = true
    return
  }
  if (ts.isCallExpression(node)) {
    // cl(…) / clsx(…) — классы в аргументах;
    // цепочка методов (['a', b].filter(Boolean).join(' ')) — в получателе
    if (ts.isPropertyAccessExpression(node.expression)) {
      readClassExpr(node.expression.expression, out, seen)
      if (node.expression.name.text === 'concat') {
        for (const arg of node.arguments) readClassExpr(arg, out, seen)
      }
      return
    }
    for (const arg of node.arguments) readClassExpr(arg, out, seen)
    return
  }
  if (ts.isIdentifier(node)) {
    // `undefined` — не переменная, а пустышка: классов не даёт и слепотой
    // не является (иначе `cond ? 'wrong' : undefined` открывал бы узел зря)
    if (node.text === 'undefined') return
    const sf = node.getSourceFile()
    const key = `${sf.fileName}::${node.text}`
    if (seen.has(key)) return
    seen.add(key)
    const init = constInitializer(sf, node.text)
    if (init) readClassExpr(init, out, seen)
    else out.open = true // проп, импорт, что угодно извне — не видим
    return
  }
  // литералы-пустышки (true/false/null/0): ни классов, ни слепоты
  if (
    node.kind === ts.SyntaxKind.TrueKeyword ||
    node.kind === ts.SyntaxKind.FalseKeyword ||
    node.kind === ts.SyntaxKind.NullKeyword ||
    ts.isNumericLiteral(node)
  ) {
    return
  }
  out.open = true
}

/** Классы из значения атрибута className (и признак слепоты). */
const readClasses = (initializer: ts.Node): ClassRead => {
  const out: ClassRead = { words: [], open: false }
  readClassExpr(initializer, out, new Set())
  out.words = [...new Set(out.words)].filter(isClassWord).map(kebabToCamel)
  return out
}

/** Находит JSX-элементы верхнего уровня внутри произвольного выражения
 *  ({cond && <el/>}, {list.map(() => <el/>)}, …), не заходя внутрь них. */
const collectJsxIn = (
  node: ts.Node,
  out: (ts.JsxElement | ts.JsxSelfClosingElement)[]
): void => {
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
    out.push(node)
    return
  }
  node.forEachChild((child) => collectJsxIn(child, out))
}

export const mergeNode = (target: SkeletonNode, source: SkeletonNode): void => {
  for (const cls of source.classes)
    if (!target.classes.includes(cls)) target.classes.push(cls)
  for (const usage of source.components) {
    const existing = target.components.find((u) => u.name === usage.name)
    if (!existing) target.components.push(usage)
    else if (usage.slot) {
      if (existing.slot) mergeNode(existing.slot, usage.slot)
      else existing.slot = usage.slot
    }
  }
  target.free = target.free || source.free
  target.openClasses = target.openClasses || source.openClasses
  target.slot = target.slot || source.slot
  for (const child of source.children) {
    const existing = target.children.find((c) => c.tag === child.tag)
    if (existing) mergeNode(existing, child)
    else target.children.push(child)
  }
}

const emptyNode = (tag: string): SkeletonNode => ({
  tag,
  classes: [],
  children: [],
  components: [],
  free: false,
  openClasses: false,
  slot: false,
})

const attachElement = (
  el: ts.JsxElement | ts.JsxSelfClosingElement,
  parent: SkeletonNode
): void => {
  const opening = ts.isJsxElement(el) ? el.openingElement : el
  const tag = opening.tagName.getText()
  if (/^[A-Z]/.test(tag)) {
    // JSX-дети места использования — на случай прозрачной обёртки
    let slot: SkeletonNode | undefined
    if (ts.isJsxElement(el) && el.children.length) {
      const content = emptyNode('#slot')
      for (const child of el.children) visitJsxChild(child, content)
      if (content.children.length || content.components.length || content.free)
        slot = content
    }
    // className места использования — для карты renders
    let read: ClassRead = { words: [], open: false }
    for (const attr of opening.attributes.properties) {
      if (
        ts.isJsxAttribute(attr) &&
        attr.name.getText() === 'className' &&
        attr.initializer
      ) {
        read = readClasses(attr.initializer)
      }
    }
    const classes = read.words

    const existing = parent.components.find((u) => u.name === tag)
    if (!existing) {
      parent.components.push({ name: tag, slot, classes, open: read.open })
    } else {
      existing.open = existing.open || read.open
      if (slot) {
        if (existing.slot) mergeNode(existing.slot, slot)
        else existing.slot = slot
      }
      for (const cls of classes) {
        if (!existing.classes?.includes(cls)) {
          existing.classes = [...(existing.classes ?? []), cls]
        }
      }
    }
    return
  }
  const node = buildNode(el)
  if (!node) return
  const existing = parent.children.find((c) => c.tag === node.tag)
  if (existing) mergeNode(existing, node)
  else parent.children.push(node)
}

const visitJsxChild = (child: ts.Node, parent: SkeletonNode): void => {
  if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) {
    attachElement(child, parent)
    return
  }
  if (ts.isJsxFragment(child)) {
    for (const c of child.children) visitJsxChild(c, parent)
    return
  }
  if (ts.isJsxExpression(child) && child.expression) {
    // {children} — слот: валидацию владельца не ослабляет, но помечаем
    // элемент — сюда вклеиваются JSX-дети места использования,
    // если компонент прозрачный
    if (
      ts.isIdentifier(child.expression) &&
      child.expression.text === 'children'
    ) {
      parent.slot = true
      return
    }
    const found: (ts.JsxElement | ts.JsxSelfClosingElement)[] = []
    collectJsxIn(child.expression, found)
    for (const el of found) attachElement(el, parent)
  }
}

const buildNode = (
  jsx: ts.JsxElement | ts.JsxSelfClosingElement
): SkeletonNode | undefined => {
  const opening = ts.isJsxElement(jsx) ? jsx.openingElement : jsx
  const tag = opening.tagName.getText()
  if (/^[A-Z]/.test(tag)) return undefined

  const node = emptyNode(tag)

  for (const attr of opening.attributes.properties) {
    if (!ts.isJsxAttribute(attr)) continue
    const attrName = attr.name.getText()
    if (attrName === 'className' && attr.initializer) {
      const read = readClasses(attr.initializer)
      node.classes.push(...read.words)
      node.openClasses = node.openClasses || read.open
    }
    // зона контента: внутренняя разметка принципиально неизвестна
    if (attrName === 'dangerouslySetInnerHTML' || attrName === 'data-content')
      node.free = true
  }

  node.classes = [...new Set(node.classes)]
    .filter(isClassWord)
    .map(kebabToCamel)

  if (ts.isJsxElement(jsx)) {
    for (const child of jsx.children) visitJsxChild(child, node)
  }
  return node
}

const unwrapJsx = (
  expr: ts.Expression
): ts.JsxElement | ts.JsxSelfClosingElement | ts.JsxFragment | undefined => {
  let e = expr
  while (ts.isParenthesizedExpression(e)) e = e.expression
  if (ts.isJsxElement(e) || ts.isJsxSelfClosingElement(e) || ts.isJsxFragment(e))
    return e
  return undefined
}

type FunctionLike =
  | ts.ArrowFunction
  | ts.FunctionDeclaration
  | ts.FunctionExpression

/** const X = memo(fn), memo(forwardRef(fn)) — достаём функцию из HOC. */
const unwrapHoc = (expr: ts.Expression): FunctionLike | undefined => {
  if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr)) return expr
  if (ts.isCallExpression(expr)) {
    for (const arg of expr.arguments) {
      const inner = unwrapHoc(arg)
      if (inner) return inner
    }
  }
  return undefined
}

const findRootJsx = (
  fn: FunctionLike
): ts.JsxElement | ts.JsxSelfClosingElement | ts.JsxFragment | undefined => {
  const body = fn.body
  if (!body) return undefined
  if (ts.isBlock(body)) {
    for (const statement of body.statements) {
      if (ts.isReturnStatement(statement) && statement.expression) {
        return unwrapJsx(statement.expression)
      }
    }
    return undefined
  }
  return unwrapJsx(body)
}

/** Извлекает скелеты всех PascalCase-компонентов файла, возвращающих JSX. */
export const extractComponents = (
  filePath: string,
  sourceText: string
): ComponentSkeleton[] => {
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )

  const candidates: { name: string; fn: FunctionLike }[] = []

  sourceFile.forEachChild((node) => {
    if (ts.isVariableStatement(node)) {
      for (const decl of node.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name) || !decl.initializer) continue
        const fn = unwrapHoc(decl.initializer)
        if (fn) candidates.push({ name: decl.name.text, fn })
      }
    }
    if (ts.isFunctionDeclaration(node) && node.name) {
      candidates.push({ name: node.name.text, fn: node })
    }
  })

  const skeletons: ComponentSkeleton[] = []
  for (const { name, fn } of candidates) {
    if (!/^[A-Z]/.test(name)) continue
    let jsx:
      | ts.JsxElement
      | ts.JsxSelfClosingElement
      | ts.JsxFragment
      | undefined = findRootJsx(fn)
    if (!jsx) continue

    // провайдер-обёртки на корне (<Provider><section …>): смотрим сквозь,
    // пока у PascalCase-корня ровно один элемент-ребёнок; className,
    // переданный обёртке, достаётся настоящему корню (кейс <Resizer
    // className="Island">)
    const passed: ClassRead = { words: [], open: false }
    while (jsx && !ts.isJsxFragment(jsx)) {
      const opening = ts.isJsxElement(jsx) ? jsx.openingElement : jsx
      if (!/^[A-Z]/.test(opening.tagName.getText())) break
      for (const attr of opening.attributes.properties) {
        if (
          ts.isJsxAttribute(attr) &&
          attr.name.getText() === 'className' &&
          attr.initializer
        ) {
          const read = readClasses(attr.initializer)
          passed.words.push(...read.words)
          passed.open = passed.open || read.open
        }
      }
      if (!ts.isJsxElement(jsx)) { jsx = undefined; break }
      const elementChildren: (ts.JsxElement | ts.JsxSelfClosingElement)[] =
        jsx.children.filter(
          (c): c is ts.JsxElement | ts.JsxSelfClosingElement =>
            ts.isJsxElement(c) || ts.isJsxSelfClosingElement(c)
        )
      if (elementChildren.length !== 1) { jsx = undefined; break }
      jsx = elementChildren[0]
    }
    if (!jsx) continue

    if (ts.isJsxFragment(jsx)) {
      const root = emptyNode('#fragment')
      for (const child of jsx.children) visitJsxChild(child, root)
      skeletons.push({ name, root, styled: false })
      continue
    }

    const root = buildNode(jsx)
    if (!root) continue
    for (const cls of passed.words) {
      if (!root.classes.includes(cls)) root.classes.push(cls)
    }
    root.openClasses = root.openClasses || passed.open
    const styled = root.classes.includes(name)
    if (styled) root.classes = root.classes.filter((c) => c !== name)
    skeletons.push({ name, root, styled })
  }
  return skeletons
}

/** Импорты файла: локальное имя → спецификатор модуля.
 *  Конвейер разрешает по ним прозрачные компоненты-тёзки:
 *  файл-владелец точно знает, откуда взят его ClientTime. */
export const extractImports = (
  filePath: string,
  sourceText: string
): Map<string, string> => {
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )
  const imports = new Map<string, string>()
  sourceFile.forEachChild((node) => {
    if (!ts.isImportDeclaration(node) || !node.importClause) return
    if (!ts.isStringLiteral(node.moduleSpecifier)) return
    const spec = node.moduleSpecifier.text
    const clause = node.importClause
    if (clause.name) imports.set(clause.name.text, spec)
    if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
      for (const el of clause.namedBindings.elements) {
        imports.set(el.name.text, spec)
      }
    }
  })
  return imports
}
