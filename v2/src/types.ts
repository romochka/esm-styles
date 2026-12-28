// esm-styles v2 — типы.
// Слой 1: значения свойств (csstype). Слой 2: структура по скелету разметки
// (скелеты генерирует v2/src/gen.ts в esm-styles-env.d.ts).

import type * as CSS from 'csstype'

/** Скалярное CSS-значение: строка (включая токены 'var(--…)') или число. */
export type CssValue = string | number

/**
 * Геометрия SVG2 (`x`, `y`, `rx`, `d`, …) — в браузерах это настоящие
 * CSS-свойства, но csstype знает только презентационные (fill, stroke).
 * Без них рисование рамки через CSS краснело бы на ровном месте.
 */
type SvgGeometry = {
  x?: CssValue
  y?: CssValue
  cx?: CssValue
  cy?: CssValue
  r?: CssValue
  rx?: CssValue
  ry?: CssValue
  d?: string
  pathLength?: CssValue
}

/** CSS-свойства в camelCase; длины принимают и числа (0, 700 и т.п.). */
export type CssProperties = CSS.Properties<CssValue> & SvgGeometry

/**
 * Свободный узел стиля: свойства плюс произвольные вложенные селекторы.
 * Используется там, где разметка неизвестна (зоны {children}, markdown)
 * и в стилях без скелета. Опечатки в именах свойств здесь не ловятся.
 */
export interface Style extends CssProperties {
  [selector: string]: Style | CssValue | undefined
}

/**
 * Служебные ключи, допустимые на любом узле скелета:
 * ':hover'/'::before', '@media (…)', '[disabled]', '.tag-like-class'.
 * Содержимое — тот же узел (внутри ':hover' доступны те же дети и классы).
 *
 * At-правила перечислены поимённо, а не общим '@${string}': конфигные
 * шорткаты ('@mobile') генератор эмитит явными ключами — они автодополняются,
 * а опечатка в них краснеет. Заодно это освобождает '@keyframes'/'@property'
 * (перекрывающиеся шаблонные index-сигнатуры TS не разрешает).
 */
export type SpecialKeys<Self> = {
  [k: `:${string}`]: Self | undefined
  [k: `@media${string}`]: Self | undefined
  [k: `@supports${string}`]: Self | undefined
  [k: `@container${string}`]: Self | undefined
  [k: `[${string}`]: Self | undefined
  [k: `.${string}`]: Self | undefined
  /** CSS-переменная: значение, а не узел (csstype их не знает) */
  [k: `--${string}`]: CssValue | undefined
  /** Явные комбинаторы: сосед (`'+ x'`, `'~ x'`), ребёнок (`'> x'`),
   *  потомок (`' .x'` — пробел, как в CSS). Их пишут там, где путь известен
   *  автору, а не скелету, поэтому разметка за ними не проверяется:
   *  внутри свободный узел с проверкой значений (слой 1). */
  [k: `+${string}`]: Style | undefined
  [k: `~${string}`]: Style | undefined
  [k: `>${string}`]: Style | undefined
  [k: ` ${string}`]: Style | undefined
}

/**
 * Граница дочернего компонента (PascalCase-ключ): позиционировать можно,
 * ключей-потомков нет — заход внутрь чужой разметки даёт ошибку типов.
 */
export type Boundary = CssProperties & SpecialKeys<CssProperties>

/**
 * Подпись стиля компонента: satisfies StyleOf<Markup.X>.
 * Слой 2: M — сгенерированный скелет разметки, уже имеющий форму
 * допустимого объекта стилей; StyleOf — тождество, оставленное как
 * стабильная точка API (слой 1 подставлял сюда свободный Style).
 */
export type StyleOf<M> = M

/** Кадры @keyframes: from / to / проценты → только свойства.
 *  CSS-переменные — тоже: анимировать можно и их (@property --dash),
 *  а csstype о них не знает, как и в обычном узле. */
export type Keyframes = {
  [step: string]: CssProperties & {
    [k: `--${string}`]: CssValue | undefined
  }
}

/** Дескрипторы @property; initialValue → initial-value, syntax
 *  можно писать без кавычек — компилятор процитирует сам. */
export type PropertyRule = {
  syntax?: string
  inherits?: boolean
  initialValue?: CssValue
}

/** Глобальные стили: ключи верхнего уровня — теги, селекторы, at-правила. */
export type GlobalStyle = {
  [selector: string]: Style | Keyframes | PropertyRule
}

// --- конфиг ------------------------------------------------------------------

/** Одна активация режима: И между полями, ИЛИ между записями списка on. */
export type ModeActivation = {
  media?: string
  selector?: string
}

export type Mode = ModeActivation & {
  /** полная форма для экзотики (v1: «.auto ∧ prefers-dark») */
  on?: ModeActivation[]
  /** от кого наследовать токены; по умолчанию — предыдущий режим */
  inherits?: string
}

export type TokenValues = {
  [token: string]: string | number | TokenValues
}

/** Коллекция («медиаобъект», в Figma — variable collection с modes):
 *  именованный набор токенов с режимами. Первый режим — дефолт (:root)
 *  и канон структуры. Значения живут НЕ в конфиге, а по одному модулю
 *  на режим: <tokensPath>/<mode>.<collection>.ts — формат обмена с Figma
 *  (одна collection.mode → один файл). Файлы токенов — чистые данные:
 *  без импортов и без satisfies, конвертер может перезаписывать их
 *  целиком; согласованность режимов проверяет зрячий линтер. */
export type Collection = {
  /** светло-тёмная ось: цвета через light-dark(), режимы — однострочники
   *  color-scheme, «auto» — нативное поведение, не режим */
  colorScheme?: boolean
  modes: { [mode: string]: Mode }
}

/** Одна точка выпуска этажа. Этажей-выходов может быть несколько:
 *  один и тот же CSS кладётся, например, минифицированным в public
 *  (отдаётся по условию) и читаемым в src (импортируется из кода). */
export type FloorOutput = {
  /** папка относительно basePath; по умолчанию — общий outputPath конфига */
  path?: string
  /** имя файла; по умолчанию `<имя этажа>.css` */
  fileName?: string
  minify?: boolean
}

/** Этаж каскада: декларативная группа пар. include — относительно
 *  stylesPath. Куда попадёт CSS — дело конфига: `outputs` перечисляет
 *  все точки выпуска, `outputPath`/`minify` — сокращение для одной.
 *  Как этот CSS потом подключается (conditional link, import в маршруте,
 *  главный файл) — дело приложения; мы только кладём файлы по местам. */
export type FloorConfig = {
  name: string
  include: string
  outputs?: FloorOutput[]
  outputPath?: string
  minify?: boolean
}

/** Метка версии стилей для cache-busting: модуль с числом, которое меняется
 *  ТОЛЬКО когда изменился хоть один выпущенный CSS. Приложение подставляет
 *  её в `?v=` — иначе браузер держит старый файл по тому же адресу. */
export type TimestampConfig = {
  /** папка относительно basePath */
  path: string
  /** по умолчанию 'styles-version.ts' */
  fileName?: string
}

export type EsmStylesConfig = {
  /** база всех путей; по умолчанию — папка самого конфига */
  basePath?: string
  /** пары и стили; по умолчанию './styles' */
  stylesPath?: string
  /** модули токенов <mode>.<collection>.ts; по умолчанию './tokens' */
  tokensPath?: string
  /** куда класть CSS; по умолчанию './css' */
  outputPath?: string
  mainCssFile?: string
  floors?: FloorConfig[]
  /** метка версии стилей для cache-busting (см. TimestampConfig) */
  timestamp?: TimestampConfig
  /** какие этажи входят в главный CSS; по умолчанию — без outputPath */
  importFloors?: string[]
  /** выносить общие префиксы соседних правил во вложенность (по умолчанию
   *  да). Смысл правил не меняется — это чистая факторизация; выключать
   *  нужно только ради браузеров старше Baseline 2023 (Chrome 112,
   *  Safari 16.5, Firefox 117) */
  nestSelectors?: boolean
  /** вес правила равен весу его последнего шага: цепочка предков уходит
   *  в `:where()` — отбирает то же самое, весит ноль. Лечит то, что
   *  специфичность росла от глубины чужой разметки, а не от намерения
   *  автора. Следствие, о котором надо знать: там, где спорят два наших
   *  правила с одинаково весящим последним шагом, победителя решает
   *  порядок в файле, а не глубина */
  flatSpecificity?: boolean
  /** откуда генерируемый esm-styles-env.ts берёт типы;
   *  по умолчанию 'esm-styles' (пакет) */
  typesImport?: string
  /** карта библиотечных компонентов с известным DOM-корнем:
   *  { Link: 'a' } — «Link рендерит a, прокидывая className и children».
   *  Декларация контракта библиотеки, а не исключение компилятора:
   *  такой компонент становится прозрачным-с-тегом в скелетах. */
  renders?: Record<string, string>
  /** '@шорткат' → at-правило ('@media …') или селектор-предок ('.dim').
   *  '@light'/'@dark' писать не нужно: их выводит коллекция с colorScheme —
   *  и для темы, выбранной вручную, и для системной. Написанный руками
   *  шорткат заслоняет выведенный (линтер об этом предупредит) */
  shortcuts?: Record<string, string>
  collections?: { [name: string]: Collection }
}
