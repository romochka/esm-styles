# Бриф для независимого агента: сайт про пакет

Это одновременно задача и эксперимент. Задача — сайт, который станет `homepage`
пакета в npm. Эксперимент — узнать, достаточно ли того, что мы отдаём наружу,
чтобы посторонний собрал на этом настоящий проект.

Поэтому агенту **не даётся ничего из этого репозитория**: только опубликованный
пакет и то, что в нём лежит. Всё, обо что он споткнётся, — наша недоработка,
а не его.

Запускать лучше в свежей сессии в пустой папке (например
`~/Multiverse/esm-styles-site`), а не подагентом отсюда: так исключается
случайное знание из нашего контекста.

---

## The prompt

```
You are building the public website for an npm package you have never used
before: a CSS compiler called `esm-styles` (version 2, published under the
`next` tag). The site will become the package's `homepage` link on npm, so it
has to be good enough to send a stranger to.

There are two jobs here, and the second one matters as much as the first.

## Job 1 — the site

Build a documentation site with a promotional landing page.

**The landing page** has to answer, for a developer who has never heard of
this: what is it, what problem does it solve, and why would I choose it over
what I already use (Tailwind, CSS Modules, styled-components, plain CSS)? Be
concrete and honest — show code, show what it compiles to, show what it catches
that other tools cannot. Do not write marketing fluff; developers can smell it.
If you find things it does badly or does not do at all, a short honest section
about that earns more trust than omitting it.

**The documentation** does not exist yet — you are writing it. The package
ships a specification (`NOTATION.md`) that explains the notation and the
reasoning behind every rule, but it is a specification, not a manual: it is
long, it argues with itself, and it is organised by concept rather than by
task. Your job is to turn what you learn into documentation a human can read in
order: getting started, the notation, configuration, tokens and theming, the
editor setup, the Vite plugin, migration from other tools if you think it is
worth covering. Structure it however you think serves the reader.

Write the docs from what you actually understand after using the thing. If some
part of the specification defeated you, that is data — see Job 2 — and it is
better to say "this part is not covered" than to paraphrase text you did not
follow.

**Constraints on the build itself.** The site must be built with the package it
documents — that is the point. Which means:

- all styling goes through esm-styles: component/style pairs, or `GlobalStyle`
  for markup you do not own. No Tailwind, no CSS Modules, no hand-written
  `.css` files, no inline `style={{}}` for anything that is not genuinely
  dynamic;
- light and dark themes through the package's own token/collection mechanism,
  with the theme following the system preference and a manual toggle;
- responsive by CSS only — media queries, container queries, fluid layout.
  Nothing that branches on the server or sniffs the user agent;
- the markup should be semantic and accessible: real headings in order,
  landmarks, keyboard-reachable controls, visible focus, sufficient contrast in
  both themes;
- `esm-styles lint` must pass with no warnings before you call it done.

**Stack and deployment.** Your choice, but it has to be deployable to a
Cloudflare Worker serving static assets. React with Vite is the shortest path
and the package has a Vite plugin, but pick what you can defend. Prepare
everything for deployment — `wrangler.toml`/`wrangler.jsonc`, the build script,
a `DEPLOY.md` with the exact commands — and then **stop**. Do not deploy. Do not
ask for or use any Cloudflare credentials. The owner will run the deploy.

## Job 2 — the feedback

Keep a log while you work, and write it up as `FEEDBACK.md` at the end. This is
not a formality; it is the reason this task exists. Be specific and be blunt —
you are the first outside user, and nothing you say will hurt anyone's feelings.

Record, as it happens:

1. **Where you got stuck.** Every moment you had to stop and work something
   out: what you were trying to do, what you expected, what happened. Include
   the ones you solved in thirty seconds — those are the cheapest to fix.
2. **What you had to re-read.** Which parts of the documentation you went back
   to more than once, and why: was it badly explained, badly placed, or just
   dense?
3. **Error and warning messages.** Every message from the compiler, the linter
   or the type checker that you did not immediately understand, or that told
   you what was wrong without telling you what to do instead. Quote them.
4. **What you looked for and did not find.** Features you assumed existed,
   documentation you expected to be there, examples you wanted.
5. **What surprised you** — pleasantly or otherwise. Places where the tool did
   something smarter than you expected, and places where it did something you
   consider wrong.
6. **The notation itself.** After a day of writing it: what reads well, what
   fights you, what you would change. You are allowed to disagree with its
   design; explain why.
7. **How it compares.** Against whatever you would normally reach for. Where it
   genuinely wins, where it loses, and who you would and would not recommend it
   to.

Two specific things we want to know, so answer them explicitly:

- **Did you use the bundled agent skill?** The package ships one; `npx
  esm-styles skill` links it into a project. Did you find it, did you use it,
  did it help — or did you work from the README and the specification instead?
- **Would you use this on a real project?** Yes or no, and the honest reason.

## Getting started

```sh
npm i -D esm-styles@next
```

Everything you need should be inside that package: `README.md`, `NOTATION.md`,
the CLI (`npx esm-styles --help` lists the commands), the Vite plugin, the TypeScript language-service plugin, and an
agent skill.

Do not go looking for the project's source repository, its issue tracker, or
any blog posts about it. If the shipped material is not enough, that is exactly
what we need to learn — write it down in FEEDBACK.md and work around it.

Node 23.6 or newer is required.
```

---

## Что мы узнаем

- **Достаточно ли README и NOTATION**, чтобы построить на пакете что-то
  настоящее без автора рядом.
- **Читается ли нотация человеком**, а не только тем, кто её придумал:
  документацию пишет тот, кто её только что выучил, — это лучший из возможных
  тестов на понятность.
- **Работают ли инструменты у постороннего**: плагин Vite, плагин языковой
  службы, `esm-styles skill`, темы через коллекции, `@mobile`-шорткаты.
- **Находится ли скилл вообще.** Если агент про него не вспомнит — значит его
  не видно, и это чинится в README, а не в скилле.
- Плюс сам сайт, который нам нужен.

## Про скаффолдинг — сознательно нет

Команды `esm-styles init` нет, и до этого прогона делать её не стоит. Настройка
с нуля — единственное, чего мы ни разу не видели со стороны, и именно её агент
пройдёт первой. Если сделать стартер сейчас, мы этот замер потеряем, а defaults
(какие этажи, какие коллекции, React или нет) придётся угадывать без единого
свидетельства.

Что стоило починить до прогона — починили: в README не было раздела
«Getting started» вовсе. Ни слова про `"type": "module"`, ни про то, что
сгенерированное окружение обязано попасть в `include` у tsconfig, — а без него
`tsc` не знает ни `StyleOf`, ни `$theme`. Проверено опытом, обе ветки.
Это документация, а не стартер: пусть агент настраивает руками, но по внятной
инструкции. Тогда его жалобы будут про суть, а не про то, чего мы забыли
написать.

Если после отзыва окажется, что настройка всё равно длинная и однообразная —
вот тогда `init`, и уже по конкретным претензиям.

## Чего мы НЕ узнаем

Что думает человек. Агент не устанет от многословия нотации, не забудет
правило через неделю и не бросит из-за неудобства. На вопросы вкуса его отзыв
— слабое свидетельство; на вопросы «понятно/непонятно» и «работает/не
работает» — сильное.
