// Компайл-тайм проверки слоя 2: структура стилей против скелетов Markup.
// Файл не исполняется. Каждый @ts-expect-error обязан давать ошибку.
//
// Линия одна: красное — там, где компилятор всеведущ (CSS: имена свойств
// и типы значений), зелёное — всё, что является утверждением о разметке
// (там жёлтое даёт линтер, слой 3). Экспорт стиля — сам корневой узел.

// Сокращённый путь: в разметке ul > li > a, уровень li можно опустить.
export const shorthandPath = {
  ul: { a: { color: 'red' } },
} satisfies StyleOf<Markup.Nav>

// Неоднозначное сокращение: p есть и в header, и в main — типы пропускают,
// уточнить путь попросит линтер.
export const ambiguousShorthand = {
  p: { fontStyle: 'italic' },
} satisfies StyleOf<Markup.Story>

// Вариант компонента и служебные ключи.
export const variantAndSpecials = {
  compact: { flexDirection: 'row' },
  ':hover': { header: { h1: { color: 'red' } } },
  '@mobile': { gap: '0.5rem' },
  '@supports (display: grid)': { display: 'grid' },
  '--story-gap': '1rem',
} satisfies StyleOf<Markup.Story>

// Шорткаты из конфига — явные ключи, поэтому опечатка в них краснеет.
export const shortcutTypo = {
  // @ts-expect-error нет такого шортката: в конфиге '@mobile', а не '@mobil'
  '@mobil': { gap: '0.5rem' },
} satisfies StyleOf<Markup.Story>

// Зона контента (data-content): ключи-селекторы свободны — разметка
// внутри prose неизвестна (markdown)…
export const contentZone = {
  section: {
    prose: {
      h2: { fontSize: '1.3rem' },
      table: { borderCollapse: 'collapse' },
    },
  },
} satisfies StyleOf<Markup.StoryPage>

// …но значения свойств проверяются даже внутри зоны контента.
export const contentZoneValues = {
  section: {
    prose: {
      // @ts-expect-error boolean не бывает CSS-значением и в зоне контента
      h2: { fontSize: true },
    },
  },
} satisfies StyleOf<Markup.StoryPage>

// Запятые: ключ законен по образцу, значения проверяются против узлов;
// состав частей — забота линтера.
export const commaKeys = {
  'img, figcaption': { margin: 0 },
} satisfies StyleOf<Markup.Gallery>

export const commaValues = {
  'img, figcaption': {
    // @ts-expect-error значения в комма-группе тоже проверяются
    display: 0,
  },
} satisfies StyleOf<Markup.Gallery>

// Соседи ('+ x' / '~ x'): разметка соседа не проверяется…
export const siblings = {
  footer: { '+ p': { marginTop: 0 } },
} satisfies StyleOf<Markup.Story>

// …но значения — проверяются (слой 1).
export const siblingValues = {
  '~ aside': {
    // @ts-expect-error boolean не бывает CSS-значением и у соседа
    display: true,
  },
} satisfies StyleOf<Markup.Story>

// @keyframes на корне экспорта — рядом со свойствами корня.
export const keyframesOk = {
  opacity: 1,
  '@keyframes pulse': {
    from: { opacity: 0.5 },
    '50%': { opacity: 0.8 },
    to: { opacity: 1 },
  },
} satisfies StyleOf<Markup.Story>

export const keyframesValues = {
  '@keyframes broken': {
    // @ts-expect-error значения кадров проверяются как обычные свойства
    from: { display: 0 },
  },
} satisfies StyleOf<Markup.Story>

// --- красное: замкнутый мир CSS -------------------------------------------

export const propertyTypo = {
  // @ts-expect-error нет такого CSS-свойства (tsc предложит 'color')
  colr: 'red',
} satisfies StyleOf<Markup.Story>

export const badValue = {
  // @ts-expect-error boolean не бывает CSS-значением
  display: true,
} satisfies StyleOf<Markup.Story>

// Ключ-тег с примитивом — не свойство и не структура, ошибка в любом случае.
export const tagWithPrimitive = {
  // @ts-expect-error 'aside' — тег, его значение обязано быть объектом
  aside: 'red',
} satisfies StyleOf<Markup.Story>

// Класс вне разметки на ЗАКРЫТОМ узле: className Story читается целиком
// (cl('Story', { compact, urgent })), поэтому это опечатка, а не свобода.
export const unknownClassClosed = {
  // @ts-expect-error в разметке Story нет класса 'argent'
  argent: { color: 'red' },
} satisfies StyleOf<Markup.Story>

// --- зелёное: утверждения о разметке (жёлтое даёт линтер) -----------------

// Тега aside в разметке Story нет — типы пропускают, линтер предупредит,
// компилятор выпустит потомковый селектор.
export const unknownElement = {
  aside: { width: '25%' },
} satisfies StyleOf<Markup.Story>

// Слот {children} строгости не добавляет и не убавляет: main приносят
// страницы, в разметке Layout его нет — обычное жёлтое, не красное.
export const slotIsNotAContentZone = {
  main: { padding: '1rem' },
} satisfies StyleOf<Markup.Layout>

// --- открытый узел: className не сводится к литералам ---------------------

// cl('Nav', { open }, section) — значение section неизвестно, класс-пространство
// узла открыто: любой класс законен.
export const openNodeClasses = {
  archive: { '--nav-accent': 'gray' },
  about: { '--nav-accent': 'gray' },
} satisfies StyleOf<Markup.Nav>

// Слепота локальна: дети открытого узла остаются строгими.
export const openNodeChildrenStayStrict = {
  ul: {
    // @ts-expect-error нет такого CSS-свойства — ul виден целиком
    colr: 'red',
  },
} satisfies StyleOf<Markup.Nav>

// --- красное: граница компонента ------------------------------------------
// Единственное категоричное утверждение о разметке: граница известна точно,
// и речь о принадлежности правила, а не о «может не совпасть». Выход есть —
// GlobalStyle, где автор прямо говорит «это про чужое».

export const boundaryReach = {
  Byline: {
    marginTop: '1rem',
    // @ts-expect-error внутрь Byline из Story лезть нельзя
    img: { width: '1rem' },
  },
} satisfies StyleOf<Markup.Story>

// --- короткие имена узлов (для фрагментов) ---------------------------------

// Тег под компонентом один — путь называть незачем: то же сокращение,
// что и в стилях. Нужно, когда большой компонент делят на модули.
export const fragmentByShortName = {
  fontSize: '2rem',
  color: 'red',
} satisfies Markup.Story.h1

// Полный путь тоже работает — это один и тот же тип.
export const fragmentByFullPath = {
  fontSize: '2rem',
} satisfies Markup.Story.header.h1
