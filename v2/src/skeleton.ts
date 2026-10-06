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
  /** дерево под узлом неизвестно, но грамматика обычная (корень, чей класс
   *  отдан чужому компоненту). Отличие от free: там ключ описывает потомка,
   *  здесь — как везде, класс на текущем элементе. Линтеру обе равно значат
   *  «структурных претензий быть не может». */
  unknownTree?: boolean
  /** className содержит выражение, не сводимое к литералам (cl('Island', route)):
   *  список классов ЭТОГО элемента неизвестен — узел открыт по классам.
   *  Дети остаются строгими: слепота локальна. */
  openClasses: boolean
  /** элемент, в который рендерятся {children} владельца */
  slot: boolean
  /** классы, написанные в разметке строкой, как они там написаны. В CSS
   *  класс попадает в kebab-форме, а сюда — в исходной; расхождение значит,
   *  что правило не совпадёт ни с чем (см. линтер). */
  literalClasses?: string[]
}

export type ComponentSkeleton = {
  name: string
  /** tag === '#fragment', если корень — React.Fragment */
  root: SkeletonNode
  /** корень несёт одноимённый PascalCase-класс → граница стилей;
   *  иначе компонент прозрачен и вклеивается в скелет владельца */
  styled: boolean
  /** тег корня известен → селектор `tag.Name`; иначе `.Name`
   *  (полиморфный корень или класс, отданный чужому компоненту) */
  rootTagKnown: boolean
  /** класс-имя отдан обёртке: она кладёт его на СВОЙ корень, а нашу разметку
   *  рендерит в своём {children}. Дерево между `.Name` и разметкой — дерево
   *  обёртки; конвейер достаёт его, если обёртка из проекта. */
  forwarded?: Forward
  /** ветки корня, где класс-имя отдан чужому компоненту, а не элементу:
   *  `href ? <Link className="X"> : <button className="X">`. Экстрактор
   *  не знает, что рендерит Link, — узнает конвейер (карта renders, обёртка
   *  из проекта); выбросить ветку значило бы соврать о теге корня */
  alternatives?: Forward[]
}

/** Класс-имя, отданный чужому компоненту в одной ветке корня. */
export type Forward = {
  /** имя обёртки, как написано в JSX */
  to: string
  /** наша разметка — то, что уйдёт в её {children} */
  content?: SkeletonNode
  /** className места использования не сводится к литералам */
  open: boolean
  /** классы места использования (кроме неразборного) — они ляжут на корень */
  classes: string[]
}

const kebabToCamel = (s: string): string =>
  s.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())

/** Обрывки шаблонов (`${a}-to-${b}` даёт '-to-') — не классы. */
const isClassWord = (c: string): boolean => /^[A-Za-z][A-Za-z0-9-]*$/.test(c)

const words = (text: string): string[] => text.split(/\s+/).filter(Boolean)

/** Результат разбора className: что прочлось и всё ли прочлось.
 *  `literal` — слова из строковых литералов, как они написаны: их форма
 *  и есть та, что окажется в DOM, и её нужно сверить с формой в CSS. */
export type ClassRead = { words: string[]; open: boolean; literal: string[] }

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
    const found = words(node.text)
    out.words.push(...found)
    out.literal.push(...found)
    return
  }
  if (ts.isTemplateExpression(node)) {
    out.words.push(...words(node.head.text))
    out.literal.push(...words(node.head.text))
    for (const span of node.templateSpans) {
      readClassExpr(span.expression, out, seen)
      out.words.push(...words(span.literal.text))
      out.literal.push(...words(span.literal.text))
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
  const out: ClassRead = { words: [], open: false, literal: [] }
  readClassExpr(initializer, out, new Set())
  out.words = [...new Set(out.words)].filter(isClassWord).map(kebabToCamel)
  out.literal = [...new Set(out.literal)].filter(isClassWord)
  return out
}

/**
 * Разметку часто собирают в переменной перед возвратом:
 *
 *   const center = mobile ? <button className="current"/> : <span className="current"/>
 *   …
 *   <div className="pager">{center}</div>
 *
 * Для `className` мы по таким const'ам уже ходим (`readClassExpr`); здесь то же
 * правило для самой разметки. Идём только по узлам, которые и так означают
 * «здесь будет элемент»: скобки, тернарник, `&&`, `||`. Внутрь вызовов
 * и обращений к свойствам не заходим — там переменная значит что угодно,
 * только не место в дереве, и втащить оттуда чужой JSX означало бы соврать
 * о разметке. Остальное, как и раньше, разбирает collectJsxIn.
 */
const throughConsts = (expr: ts.Expression, seen: Set<string>): ts.Node[] => {
  if (ts.isParenthesizedExpression(expr))
    return throughConsts(expr.expression, seen)
  if (ts.isIdentifier(expr)) {
    const sf = expr.getSourceFile()
    const key = `${sf.fileName}::${expr.text}`
    if (seen.has(key)) return []
    seen.add(key)
    const init = constInitializer(sf, expr.text)
    return init ? throughConsts(init, seen) : []
  }
  if (ts.isConditionalExpression(expr))
    return [
      ...throughConsts(expr.whenTrue, seen),
      ...throughConsts(expr.whenFalse, seen),
    ]
  if (ts.isBinaryExpression(expr)) {
    const kind = expr.operatorToken.kind
    if (kind === ts.SyntaxKind.AmpersandAmpersandToken)
      return throughConsts(expr.right, seen) // слева условие
    if (
      kind === ts.SyntaxKind.BarBarToken ||
      kind === ts.SyntaxKind.QuestionQuestionToken
    )
      return [
        ...throughConsts(expr.left, seen),
        ...throughConsts(expr.right, seen),
      ]
  }
  return [expr]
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
  for (const cls of source.literalClasses ?? [])
    if (!target.literalClasses?.includes(cls))
      target.literalClasses = [...(target.literalClasses ?? []), cls]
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
  // <Context.Provider> и прочие теги через точку: файла за таким именем нет,
  // резолвить нечего, а практически это всегда обёртка, рендерящая детей.
  // Считать её границей — значит потерять поддерево; вклеиваем на месте.
  if (tag.includes('.')) {
    if (ts.isJsxElement(el)) {
      for (const child of el.children) visitJsxChild(child, parent)
    }
    return
  }
  if (/^[A-Z]/.test(tag)) {
    // JSX-дети места использования — на случай прозрачной обёртки
    let slot: SkeletonNode | undefined
    if (ts.isJsxElement(el) && el.children.length) {
      const content = emptyNode('#slot')
      for (const child of el.children) visitJsxChild(child, content)
      // одинокий {children} тоже содержимое: провайдер контекста или
      // обёртка с одним {children} передают разметку места использования дальше
      if (
        content.children.length ||
        content.components.length ||
        content.free ||
        content.slot
      )
        slot = content
    }
    // className места использования — для карты renders
    let read: ClassRead = { words: [], open: false, literal: [] }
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
    for (const node of throughConsts(child.expression, new Set()))
      collectJsxIn(node, found)
    for (const el of found) attachElement(el, parent)
  }
}

const buildNode = (
  jsx: ts.JsxElement | ts.JsxSelfClosingElement,
  /** тег приходит извне (проп `as`) — узел свой, но имя тега неизвестно */
  dynamicTag = false
): SkeletonNode | undefined => {
  const opening = ts.isJsxElement(jsx) ? jsx.openingElement : jsx
  const tag = opening.tagName.getText()
  if (/^[A-Z]/.test(tag) && !dynamicTag) return undefined

  const node = emptyNode(dynamicTag ? '' : tag)

  for (const attr of opening.attributes.properties) {
    if (!ts.isJsxAttribute(attr)) continue
    const attrName = attr.name.getText()
    if (attrName === 'className' && attr.initializer) {
      const read = readClasses(attr.initializer)
      node.classes.push(...read.words)
      if (read.literal.length) {
        node.literalClasses = [...(node.literalClasses ?? []), ...read.literal]
      }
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

type JsxEl = ts.JsxElement | ts.JsxSelfClosingElement

/** Места на уровне: элемент — одно место; ветки тернарника или `&&` —
 *  тоже одно место (одновременно они не существуют), а вот соседи — разные. */
const slotsOfChildren = (jsx: ts.Node): JsxEl[][] => {
  const slots: JsxEl[][] = []
  const children = ts.isJsxElement(jsx)
    ? jsx.children
    : ts.isJsxFragment(jsx)
      ? jsx.children
      : []
  for (const child of children) {
    if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) {
      slots.push([child])
      continue
    }
    if (ts.isJsxFragment(child)) {
      slots.push(...slotsOfChildren(child))
      continue
    }
    if (ts.isJsxExpression(child) && child.expression) {
      const found: JsxEl[] = []
      for (const node of throughConsts(child.expression, new Set()))
        collectJsxIn(node, found)
      if (found.length) slots.push(found)
    }
  }
  return slots
}

const carriesClass = (el: JsxEl, name: string): boolean => {
  const opening = ts.isJsxElement(el) ? el.openingElement : el
  for (const attr of opening.attributes.properties) {
    if (
      ts.isJsxAttribute(attr) &&
      attr.name.getText() === 'className' &&
      attr.initializer &&
      readClasses(attr.initializer).words.includes(name)
    ) {
      return true
    }
  }
  return false
}

const tagNameOf = (el: JsxEl): string =>
  (ts.isJsxElement(el) ? el.openingElement : el).tagName.getText()

const isComponentEl = (el: JsxEl): boolean => /^[A-Z]/.test(tagNameOf(el))

/**
 * `<Component>` с тегом из пропа (`as: Component = 'section'`) — это СВОЙ
 * элемент с неизвестным тегом, а не чужой компонент. Отличаем по тому, что
 * имя не объявлено в файле и не импортировано: значит, это локальная
 * привязка — проп или переменная.
 */
const isDynamicTag = (el: JsxEl, known: ReadonlySet<string>): boolean =>
  isComponentEl(el) && !known.has(tagNameOf(el).split('.')[0])

type BoundarySearch =
  | {
      kind: 'element'
      node: SkeletonNode
      tagKnown: boolean
      /** ветки того же места, где класс ушёл чужому компоненту */
      alternatives: Forward[]
    }
  | { kind: 'forwarded'; forward: Forward }
  /** класс отдан нескольким чужим компонентам: дерево — только если
   *  конвейер развернёт их все */
  | { kind: 'blind'; alternatives: Forward[] }
  | { kind: 'none' }

/**
 * Ищет корень стилей — элемент, несущий класс-имя компонента.
 *
 * Обход по уровням сверху вниз; всё, что над найденным элементом (обёртки,
 * провайдеры, чужие компоненты), значения не имеет: селекторы смотрят только
 * вниз, поэтому чужая разметка сверху нам не мешает.
 *
 * На уровне должен быть ровно ОДИН носитель класса. Два носителя на одном
 * уровне (`<div><section className="X"/><footer className="X"/></div>`) —
 * корня нет: какой из них считать началом дерева, знает только автор.
 * Носитель ниже найденного корня не мешает: он уже внутри дерева.
 */
/**
 * Класс ушёл на обёртку. Запоминаем, на какую и с какой разметкой: если она
 * из проекта, её дерево нам известно, и конвейер восстановит путь от `.Name`
 * до нашей разметки целиком.
 *
 * Несколько альтернатив в одном месте (`cond ? <A/> : <B/>`) — обёртки разные,
 * а дерево у них общим быть не обязано; тут по-прежнему остаётся слепота.
 */
const forwardOf = (el: JsxEl): Forward => {
  const opening = ts.isJsxElement(el) ? el.openingElement : el
  let open = false
  let classes: string[] = []
  for (const attr of opening.attributes.properties) {
    if (
      ts.isJsxAttribute(attr) &&
      attr.name.getText() === 'className' &&
      attr.initializer
    ) {
      const read = readClasses(attr.initializer)
      open = read.open
      classes = read.words.filter(isClassWord).map(kebabToCamel)
    }
  }
  let content: SkeletonNode | undefined
  if (ts.isJsxElement(el) && el.children.length) {
    const node = emptyNode('#slot')
    for (const child of el.children) visitJsxChild(child, node)
    if (node.children.length || node.components.length || node.free)
      content = node
  }
  return { to: tagNameOf(el), content, open, classes }
}

const forwardedTo = (alternatives: JsxEl[]): BoundarySearch =>
  alternatives.length === 1
    ? { kind: 'forwarded', forward: forwardOf(alternatives[0]) }
    : { kind: 'blind', alternatives: alternatives.map(forwardOf) }

const findBoundary = (
  roots: (ts.JsxElement | ts.JsxSelfClosingElement | ts.JsxFragment)[],
  name: string,
  known: ReadonlySet<string>
): BoundarySearch => {
  // корни-элементы — варианты одного места, поэтому в одном слоте;
  // фрагмент раскрывается в свои места, как и раньше
  const alternatives = roots.filter(
    (r): r is JsxEl => !ts.isJsxFragment(r)
  )
  let level: JsxEl[][] = [
    ...(alternatives.length ? [alternatives] : []),
    ...roots
      .filter((r) => ts.isJsxFragment(r))
      .flatMap((r) => slotsOfChildren(r)),
  ]

  while (level.length) {
    const bearing = level.filter((slot) =>
      slot.some((el) => carriesClass(el, name))
    )
    if (bearing.length > 1) return { kind: 'none' }
    if (bearing.length === 1) {
      const alternatives = bearing[0].filter((el) => carriesClass(el, name))
      const elements = alternatives.filter(
        (el) => !isComponentEl(el) || isDynamicTag(el, known)
      )
      // класс отдан чужому компоненту — он положит его на свой корень
      if (!elements.length) return forwardedTo(alternatives)
      const nodes = elements
        .map((el) => buildNode(el, isDynamicTag(el, known)))
        .filter((n): n is SkeletonNode => !!n)
      if (!nodes.length) return forwardedTo(alternatives)
      // альтернативы одного места сливаются; если теги разные (полиморфный
      // корень `href ? <a> : <button>`) или тег динамический — тег в селектор
      // не пойдёт, но дерево под ним мы знаем и проверяем
      const node = nodes[0]
      const tagKnown =
        !!node.tag && nodes.every((n) => n.tag === node.tag)
      for (const other of nodes.slice(1)) mergeNode(node, other)
      const foreign = alternatives
        .filter((el) => isComponentEl(el) && !isDynamicTag(el, known))
        .map(forwardOf)
      return { kind: 'element', node, tagKnown, alternatives: foreign }
    }
    const next: JsxEl[][] = []
    for (const slot of level) {
      for (const el of slot) next.push(...slotsOfChildren(el))
    }
    level = next
  }
  return { kind: 'none' }
}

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

/**
 * Все корни компонента. Их бывает несколько: ранние возвраты — это тот же
 * «одно место, разные варианты», что и `href ? <a> : <button>`, только
 * записанный через `if`. Взять один (раньше — последний) значит потерять
 * остальные ветки: у switch-опции так терялись оба `<span>`, и оставалась
 * только ссылка.
 *
 * Сам возврат разбирается как место в дереве: тернарник, `&&`, скобки и const
 * дают варианты, как у детей. Раньше здесь признавался только голый JSX, и
 * `return href ? <a/> : <button/>` оставлял пару без корня — молча.
 *
 * `return null` корнем не считается — unwrapJsx его отсеивает.
 */
const findRootJsx = (
  fn: FunctionLike
): (ts.JsxElement | ts.JsxSelfClosingElement | ts.JsxFragment)[] => {
  const body = fn.body
  if (!body) return []
  const out: (ts.JsxElement | ts.JsxSelfClosingElement | ts.JsxFragment)[] = []
  const collect = (expr: ts.Expression): void => {
    for (const node of throughConsts(expr, new Set())) {
      const jsx = ts.isExpression(node) ? unwrapJsx(node) : undefined
      if (jsx) out.push(jsx)
    }
  }
  if (!ts.isBlock(body)) {
    collect(body)
    return out
  }
  const visit = (node: ts.Node): void => {
    if (ts.isReturnStatement(node)) {
      if (node.expression) collect(node.expression)
      return
    }
    // вложенная функция возвращает своё, а не корень компонента
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isFunctionExpression(node) ||
      ts.isArrowFunction(node)
    )
      return
    node.forEachChild(visit)
  }
  visit(body)
  return out
}

const parseTsx = (filePath: string, sourceText: string): ts.SourceFile =>
  ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )

/** Извлекает скелеты всех PascalCase-компонентов файла, возвращающих JSX. */
export const extractComponents = (
  filePath: string,
  sourceText: string
): ComponentSkeleton[] => componentsOf(parseTsx(filePath, sourceText))

/** Всё, что ядро берёт из одного .tsx, — за один разбор. Разбор — самое
 *  дорогое, что тут есть, а скелет и импорты читаются из одного и того же
 *  дерева. */
export const extractFile = (
  filePath: string,
  sourceText: string
): {
  components: ComponentSkeleton[]
  imports: Map<string, string>
  contexts: string[]
} => {
  const sourceFile = parseTsx(filePath, sourceText)
  return {
    components: componentsOf(sourceFile),
    imports: importsOf(sourceFile),
    contexts: contextsOf(sourceFile),
  }
}

/**
 * Контексты, объявленные в файле: `const X = createContext(…)`
 * (и `React.createContext`, и с типом-аргументом). `<X value>` из React 19 —
 * провайдер: DOM он не рисует, только передаёт children, и узлом скелета
 * быть не должен. Узнать его по одному JSX нельзя — `<X>` выглядит как
 * любой компонент, — поэтому смотрим, чем X объявлен.
 */
const contextsOf = (sourceFile: ts.SourceFile): string[] => {
  const names: string[] = []
  sourceFile.forEachChild((node) => {
    if (!ts.isVariableStatement(node)) return
    for (const decl of node.declarationList.declarations) {
      if (!ts.isIdentifier(decl.name) || !decl.initializer) continue
      if (!ts.isCallExpression(decl.initializer)) continue
      const callee = decl.initializer.expression
      const fn = ts.isPropertyAccessExpression(callee) ? callee.name : callee
      if (ts.isIdentifier(fn) && fn.text === 'createContext')
        names.push(decl.name.text)
    }
  })
  return names
}

/** Контексты .ts-файла. Разбираем, только если в тексте вообще есть
 *  createContext: в .ts проекта их единицы, а файлов много. */
export const extractContexts = (filePath: string, sourceText: string): string[] =>
  sourceText.includes('createContext')
    ? contextsOf(
        ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS)
      )
    : []

const componentsOf = (sourceFile: ts.SourceFile): ComponentSkeleton[] => {
  const candidates: { name: string; fn: FunctionLike }[] = []
  // имена, которые в этом файле точно означают компонент: импортированные
  // и объявленные наверху. Всё остальное PascalCase в JSX — локальная
  // привязка, то есть тег из пропа
  const known = new Set<string>()

  sourceFile.forEachChild((node) => {
    if (ts.isImportDeclaration(node) && node.importClause) {
      const clause = node.importClause
      if (clause.name) known.add(clause.name.text)
      const bindings = clause.namedBindings
      if (bindings && ts.isNamedImports(bindings)) {
        for (const el of bindings.elements) known.add(el.name.text)
      }
      if (bindings && ts.isNamespaceImport(bindings)) {
        known.add(bindings.name.text)
      }
    }
    if (ts.isVariableStatement(node)) {
      for (const decl of node.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name)) continue
        known.add(decl.name.text)
        if (!decl.initializer) continue
        const fn = unwrapHoc(decl.initializer)
        if (fn) candidates.push({ name: decl.name.text, fn })
      }
    }
    if (ts.isFunctionDeclaration(node) && node.name) {
      known.add(node.name.text)
      candidates.push({ name: node.name.text, fn: node })
    }
  })

  const skeletons: ComponentSkeleton[] = []
  for (const { name, fn } of candidates) {
    if (!/^[A-Z]/.test(name)) continue
    const roots = findRootJsx(fn)
    if (!roots.length) continue
    const jsx = roots[0]

    const found = findBoundary(roots, name, known)

    if (found.kind === 'forwarded') {
      // Класс-имя компонента отдан обёртке (<Resizer className='Island'>).
      // Она кладёт его на СВОЙ корень и рендерит нашу разметку в своём
      // {children} — то есть путь от `.Island` до нашего <section> есть, и он
      // весь внутри обёртки. Смотреть ВВЕРХ по-прежнему нельзя, но сюда и не
      // надо: конвейер возьмёт скелет обёртки и вклеит в него нашу разметку.
      //
      // Пока — пустой открытый узел плюс заявка на разворот. Если обёртка
      // не из проекта (библиотечная) или у неё нет {children}, заявка
      // не сработает и останется прежняя слепота — см. конвейер.
      const root = emptyNode('')
      root.openClasses = true
      root.unknownTree = true
      skeletons.push({
        name,
        root,
        styled: true,
        rootTagKnown: false,
        forwarded: found.forward,
      })
      continue
    }

    if (found.kind === 'blind') {
      // Носителей класса несколько и все они — чужие компоненты: какое из
      // деревьев считать своим, не знает никто. Узел открыт, но НЕ свободен:
      // неизвестно дерево, а не то, чья это разметка. Внутри зоны контента
      // ключи описывают чужую разметку, здесь — свою, просто на неизвестной
      // глубине; поэтому узел остаётся узлом (пустым), и стиль пишется
      // как обычно.
      const root = emptyNode('')
      root.openClasses = true
      root.unknownTree = true
      skeletons.push({
        name,
        root,
        styled: true,
        rootTagKnown: false,
        alternatives: found.alternatives,
      })
      continue
    }

    if (found.kind === 'none') {
      // класса-имени нет нигде — компонент прозрачен: его разметка вклеится
      // в скелет владельца (обычная точка сборки, не граница стилей).
      // Несколько корней (ранние возвраты) — это варианты одного места,
      // и вклеиваются они все: фрагмент как раз и значит «несколько мест»
      const plain =
        roots.length === 1 && !ts.isJsxFragment(jsx) && !isComponentEl(jsx)
      const root = plain ? buildNode(jsx) : emptyNode('#fragment')
      if (!root) continue
      if (!plain) {
        for (const r of roots) visitJsxChild(r, root)
      }
      skeletons.push({ name, root, styled: false, rootTagKnown: true })
      continue
    }

    // Найден ровно один носитель класса на своём уровне: он и есть корень
    // стилей. Всё, что над ним, нас не касается — селекторы вниз не смотрят.
    const root = found.node
    root.classes = root.classes.filter((c) => c !== name)
    skeletons.push({
      name,
      root,
      styled: true,
      rootTagKnown: found.tagKnown,
      ...(found.alternatives.length ? { alternatives: found.alternatives } : {}),
    })
  }
  return skeletons
}

/** Импорты файла: локальное имя → спецификатор модуля.
 *  Конвейер разрешает по ним прозрачные компоненты-тёзки:
 *  файл-владелец точно знает, откуда взят его ClientTime. */
export const extractImports = (
  filePath: string,
  sourceText: string
): Map<string, string> => importsOf(parseTsx(filePath, sourceText))

const importsOf = (sourceFile: ts.SourceFile): Map<string, string> => {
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
