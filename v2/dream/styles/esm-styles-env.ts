// Сгенерировано esm-styles v2 — руками не редактировать.
// Перегенерация: esm-styles gen (или watch).
//
// 1. Справочники — ambient-глобалы: среда исполнения стилей даёт их сама.
// 2. Markup — скелеты разметки, извлечённые из .tsx-половинок пар.
//    Нотация та же, что в стилях: тег — элемент, camelCase — класс,
//    PascalCase — граница компонента. Скелет — это стиль без свойств.
//    Экспорт стиля — сам корневой узел: вершины с тегом корня нет.
//    Узел знает себя и прямых детей; сокращённые пути и незнакомые теги
//    проходят общим хвостом, разбирает их линтер (жёлтое).

declare const $device: (typeof import('./$device'))['default']
declare const $theme: (typeof import('./$theme'))['default']

type StyleOf<M> = import('../../src/types').StyleOf<M>
type GlobalStyle = import('../../src/types').GlobalStyle

declare namespace Markup {
  type Css = import('../../src/types').CssProperties
  type CssValue = import('../../src/types').CssValue
  type Special<S> = import('../../src/types').SpecialKeys<S>
  type Boundary = import('../../src/types').Boundary
  type Free = import('../../src/types').Style
  type Keyframes = import('../../src/types').Keyframes
  type PropertyRule = import('../../src/types').PropertyRule

  /** Ключ решается значением: примитив — CSS-свойство, объект — класс-тёзка. */
  type CssOrNode = { [K in keyof Css]?: Css[K] | object }
  type TagName = 'a' | 'abbr' | 'address' | 'area' | 'article' | 'aside' | 'audio' | 'b' | 'base' | 'bdi' | 'bdo' | 'blockquote' | 'body' | 'br' | 'button' | 'canvas' | 'caption' | 'circle' | 'cite' | 'code' | 'col' | 'colgroup' | 'data' | 'datalist' | 'dd' | 'defs' | 'del' | 'details' | 'dfn' | 'dialog' | 'div' | 'dl' | 'dt' | 'ellipse' | 'em' | 'embed' | 'fieldset' | 'figcaption' | 'figure' | 'footer' | 'form' | 'g' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'head' | 'header' | 'hgroup' | 'hr' | 'html' | 'i' | 'iframe' | 'img' | 'input' | 'ins' | 'kbd' | 'label' | 'legend' | 'li' | 'line' | 'link' | 'main' | 'map' | 'mark' | 'menu' | 'meta' | 'meter' | 'nav' | 'noscript' | 'object' | 'ol' | 'optgroup' | 'option' | 'output' | 'p' | 'path' | 'picture' | 'polygon' | 'polyline' | 'pre' | 'progress' | 'q' | 'rect' | 'rp' | 'rt' | 'ruby' | 's' | 'samp' | 'script' | 'search' | 'section' | 'select' | 'slot' | 'small' | 'source' | 'span' | 'strong' | 'style' | 'sub' | 'summary' | 'sup' | 'svg' | 'table' | 'tbody' | 'td' | 'template' | 'text' | 'textarea' | 'tfoot' | 'th' | 'thead' | 'time' | 'title' | 'tr' | 'track' | 'u' | 'ul' | 'use' | 'var' | 'video' | 'wbr'
  /** Хвост из тегов: сокращённые пути и разметка, которой мы не видели.
   *  Структуру за таким прыжком мы не знаем — знаем только, что это узел,
   *  поэтому значение свободное: имена и значения CSS-свойств проверяются
   *  и подсказываются по-прежнему, а дерево — забота линтера.
   *  Значение — объект, поэтому `aside: 'x'` остаётся ошибкой.
   *  Own — собственные дети узла: они объявлены точно и в хвост не входят,
   *  иначе объявление конфликтовало бы с унаследованным (TS2430). */
  type AnyTag<Own extends string = never> = Partial<
    Record<Exclude<TagName, Own>, Free>
  >
  /** '@шорткаты' из конфига — автодополняются, опечатка краснеет.
   *  Шорткатов нет — Record<never, S>: пустой набор ключей, но параметр
   *  использован (index-сигнатура с never незаконна, TS1268). */
  type Shortcuts<S> = { '@dark'?: S; '@mobile'?: S }
  /** Общая часть каждого узла; собственные ключи узел объявляет сам,
   *  и объявленный член перекрывает одноимённый из общей части. */
  type Node<S, Own extends string = never> =
    CssOrNode & Special<S> & AnyTag<Own> & Shortcuts<S>

  /** `<main className="ArchivePage">` — app/archive/page.tsx */
  interface ArchivePage extends Node<ArchivePage, 'h2' | 'section'> {
    [k: `${string},${string}`]: ArchivePage | ArchivePage.h2 | ArchivePage.section | undefined
    h2?: ArchivePage.h2
    section?: ArchivePage.section
    [k: `@keyframes ${string}`]: Keyframes
    [k: `@property --${string}`]: PropertyRule
  }
  namespace ArchivePage {
    interface h2 extends Node<ArchivePage.h2> {
      [k: `${string},${string}`]: ArchivePage.h2 | undefined
    }
    interface section extends Node<ArchivePage.section, 'h3' | 'ul'> {
      [k: `${string},${string}`]: ArchivePage.section | ArchivePage.section.h3 | ArchivePage.section.ul | undefined
      h3?: ArchivePage.section.h3
      ul?: ArchivePage.section.ul
    }
    namespace section {
      interface h3 extends Node<ArchivePage.section.h3> {
        [k: `${string},${string}`]: ArchivePage.section.h3 | undefined
      }
      interface ul extends Node<ArchivePage.section.ul, 'li'> {
        [k: `${string},${string}`]: ArchivePage.section.ul | ArchivePage.section.ul.li | undefined
        li?: ArchivePage.section.ul.li
      }
      namespace ul {
        interface li extends Node<ArchivePage.section.ul.li, 'a' | 'time'> {
          [k: `${string},${string}`]: ArchivePage.section.ul.li | ArchivePage.section.ul.li.a | ArchivePage.section.ul.li.time | undefined
          a?: ArchivePage.section.ul.li.a
          time?: ArchivePage.section.ul.li.time
        }
        namespace li {
          interface a extends Node<ArchivePage.section.ul.li.a> {
            [k: `${string},${string}`]: ArchivePage.section.ul.li.a | undefined
          }
          interface time extends Node<ArchivePage.section.ul.li.time> {
            [k: `${string},${string}`]: ArchivePage.section.ul.li.time | undefined
          }
        }
      }
    }
    type a = ArchivePage.section.ul.li.a
    type h3 = ArchivePage.section.h3
    type li = ArchivePage.section.ul.li
    type time = ArchivePage.section.ul.li.time
    type ul = ArchivePage.section.ul
  }

  /** `<body className="Layout">` — app/layout.tsx */
  interface Layout extends Node<Layout, 'header' | 'footer'> {
    [k: `${string},${string}`]: Layout | Layout.header | Layout.footer | undefined
    header?: Layout.header
    footer?: Layout.footer
    [k: `@keyframes ${string}`]: Keyframes
    [k: `@property --${string}`]: PropertyRule
  }
  namespace Layout {
    interface header extends Node<Layout.header, 'a'> {
      [k: `${string},${string}`]: Layout.header | Layout.header.a | undefined
      Nav?: Boundary
      a?: Layout.header.a
    }
    namespace header {
      interface a extends Node<Layout.header.a> {
        [k: `${string},${string}`]: Layout.header.a | undefined
        logo?: Layout.header.a
      }
    }
    interface footer extends Node<Layout.footer, 'small'> {
      [k: `${string},${string}`]: Layout.footer | Layout.footer.small | undefined
      small?: Layout.footer.small
    }
    namespace footer {
      interface small extends Node<Layout.footer.small> {
        [k: `${string},${string}`]: Layout.footer.small | undefined
      }
    }
    type a = Layout.header.a
    type small = Layout.footer.small
  }

  /** `<main className="HomePage">` — app/page.tsx */
  interface HomePage extends Node<HomePage, 'h2' | 'section'> {
    [k: `${string},${string}`]: HomePage | HomePage.h2 | HomePage.section | undefined
    h2?: HomePage.h2
    section?: HomePage.section
    [k: `@keyframes ${string}`]: Keyframes
    [k: `@property --${string}`]: PropertyRule
  }
  namespace HomePage {
    interface h2 extends Node<HomePage.h2> {
      [k: `${string},${string}`]: HomePage.h2 | undefined
    }
    interface section extends Node<HomePage.section> {
      [k: `${string},${string}`]: HomePage.section | undefined
      feed?: HomePage.section
      Story?: Boundary
    }
  }

  /** `<main className="StoryPage">` — app/story/[slug]/page.tsx */
  interface StoryPage extends Node<StoryPage, 'section' | 'nav'> {
    [k: `${string},${string}`]: StoryPage | StoryPage.section | StoryPage.nav | undefined
    Story?: Boundary
    Gallery?: Boundary
    section?: StoryPage.section
    nav?: StoryPage.nav
    [k: `@keyframes ${string}`]: Keyframes
    [k: `@property --${string}`]: PropertyRule
  }
  namespace StoryPage {
    interface section extends Css, Special<StoryPage.section> {
      [k: string]: Free | CssValue | StoryPage.section | undefined
      prose?: StoryPage.section
    }
    interface nav extends Node<StoryPage.nav, 'h3'> {
      [k: `${string},${string}`]: StoryPage.nav | StoryPage.nav.h3 | undefined
      related?: StoryPage.nav
      Story?: Boundary
      h3?: StoryPage.nav.h3
    }
    namespace nav {
      interface h3 extends Node<StoryPage.nav.h3> {
        [k: `${string},${string}`]: StoryPage.nav.h3 | undefined
      }
    }
    type h3 = StoryPage.nav.h3
  }

  /** `<address className="Byline">` — components/byline.tsx */
  interface Byline extends Node<Byline, 'img' | 'b' | 'time'> {
    [k: `${string},${string}`]: Byline | Byline.img | Byline.b | Byline.time | undefined
    img?: Byline.img
    b?: Byline.b
    time?: Byline.time
    [k: `@keyframes ${string}`]: Keyframes
    [k: `@property --${string}`]: PropertyRule
  }
  namespace Byline {
    interface img extends Node<Byline.img> {
      [k: `${string},${string}`]: Byline.img | undefined
    }
    interface b extends Node<Byline.b> {
      [k: `${string},${string}`]: Byline.b | undefined
    }
    interface time extends Node<Byline.time> {
      [k: `${string},${string}`]: Byline.time | undefined
    }
  }

  /** `<figure className="Gallery">` — components/gallery.tsx */
  interface Gallery extends Node<Gallery, 'img' | 'figcaption'> {
    [k: `${string},${string}`]: Gallery | Gallery.img | Gallery.figcaption | undefined
    img?: Gallery.img
    figcaption?: Gallery.figcaption
    [k: `@keyframes ${string}`]: Keyframes
    [k: `@property --${string}`]: PropertyRule
  }
  namespace Gallery {
    interface img extends Node<Gallery.img> {
      [k: `${string},${string}`]: Gallery.img | undefined
    }
    interface figcaption extends Node<Gallery.figcaption> {
      [k: `${string},${string}`]: Gallery.figcaption | undefined
    }
  }

  /** `<nav className="Nav">` — components/nav.tsx */
  interface Nav extends Node<Nav, 'button' | 'ul'> {
    [k: `${string},${string}`]: Nav | Nav.button | Nav.ul | undefined
    open?: Nav
    button?: Nav.button
    ul?: Nav.ul
    [k: string]: Free | CssValue | object | undefined
    [k: `@keyframes ${string}`]: Keyframes
    [k: `@property --${string}`]: PropertyRule
  }
  namespace Nav {
    interface button extends Node<Nav.button> {
      [k: `${string},${string}`]: Nav.button | undefined
      wrong?: Nav.button
    }
    interface ul extends Node<Nav.ul, 'li'> {
      [k: `${string},${string}`]: Nav.ul | Nav.ul.li | undefined
      li?: Nav.ul.li
    }
    namespace ul {
      interface li extends Node<Nav.ul.li, 'a'> {
        [k: `${string},${string}`]: Nav.ul.li | Nav.ul.li.a | undefined
        a?: Nav.ul.li.a
      }
      namespace li {
        interface a extends Node<Nav.ul.li.a> {
          [k: `${string},${string}`]: Nav.ul.li.a | undefined
          active?: Nav.ul.li.a
        }
      }
    }
    type a = Nav.ul.li.a
    type li = Nav.ul.li
  }

  /** `<article className="Story">` — components/story.tsx */
  interface Story extends Node<Story, 'header' | 'main' | 'footer'> {
    [k: `${string},${string}`]: Story | Story.header | Story.main | Story.footer | undefined
    compact?: Story
    urgent?: Story
    Byline?: Boundary
    header?: Story.header
    main?: Story.main
    footer?: Story.footer
    [k: `@keyframes ${string}`]: Keyframes
    [k: `@property --${string}`]: PropertyRule
  }
  namespace Story {
    interface header extends Node<Story.header, 'h1' | 'p'> {
      [k: `${string},${string}`]: Story.header | Story.header.h1 | Story.header.p | undefined
      h1?: Story.header.h1
      p?: Story.header.p
    }
    namespace header {
      interface h1 extends Node<Story.header.h1> {
        [k: `${string},${string}`]: Story.header.h1 | undefined
      }
      interface p extends Node<Story.header.p> {
        [k: `${string},${string}`]: Story.header.p | undefined
      }
    }
    interface main extends Node<Story.main, 'img' | 'p'> {
      [k: `${string},${string}`]: Story.main | Story.main.img | Story.main.p | undefined
      img?: Story.main.img
      p?: Story.main.p
    }
    namespace main {
      interface img extends Node<Story.main.img> {
        [k: `${string},${string}`]: Story.main.img | undefined
      }
      interface p extends Node<Story.main.p> {
        [k: `${string},${string}`]: Story.main.p | undefined
      }
    }
    interface footer extends Node<Story.footer, 'a'> {
      [k: `${string},${string}`]: Story.footer | Story.footer.a | undefined
      a?: Story.footer.a
    }
    namespace footer {
      interface a extends Node<Story.footer.a> {
        [k: `${string},${string}`]: Story.footer.a | undefined
      }
    }
    type a = Story.footer.a
    type h1 = Story.header.h1
    type img = Story.main.img
  }
}
