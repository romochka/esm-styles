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

**Evidence, not impressions.** Wherever you state that the tool does something
— especially when you are praising it — point at where you saw it: the file and
line, the compiled CSS, the command output. A claim you cannot point at is a
claim you inferred, and inferred behaviour belongs in a separate list of
"things I assumed were true". This is not distrust; it is the difference
between a report we can act on and one we have to re-derive.

One specific thing we want to know, so answer it explicitly:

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

## Вопрос вдогонку — только после FEEDBACK.md

```
One more question, now that you are done: did you find anything in the package
aimed specifically at an agent rather than at a human reader? If you did — what
was it, how did you come across it, and did it change how you worked?
```

Отдельным сообщением и после отзыва, потому что иначе замер портится: спросить
«нашёл ли ты скилл» в брифе — значит сообщить, что скилл есть. Так и вышло
в первом круге: вопрос стоял в Job 2, который агент читает до начала работы,
и там же лежала команда `npx esm-styles skill`. Теперь она описана в README —
пусть находится оттуда или не находится вовсе.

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

---

# Что вышло: круг первый

Сайт собрал Gemini 3.1 Pro, за ~15 минут, по опубликованной alpha.7 и без
нашего участия. Сайт работает и выглядит прилично. Но интереснее то, что он
вскрыл, — четыре правки, из них три такие, которых изнутри было не увидеть.

1. **Окружение теряло глобалы при `moduleDetection: "force"`** — а это то, что
   Vite ставит в сгенерированный tsconfig по умолчанию. Файл без импортов
   и экспортов глобален сам по себе, но ровно до тех пор, пока кто-то
   не объявил все файлы модулями; после этого `$theme` и `StyleOf` исчезают,
   а ошибка выглядит как «Cannot find name», без намёка на причину. Агент
   выкрутился двумя костылями: `moduleDetection: auto` и `/// reference`.
   Починено в корне: окружение — модуль, явно расширяющий глобальную область.
   Проверено на его же проекте, в его ломавшейся конфигурации: 53 ошибки → 0.

2. **Модуль токенов без `export default`** падал глубоко внутри на «Cannot
   convert undefined or null to object», не назвав файл. Теперь называет файл
   и угадывает причину.

3. **Мёртвая граница компонента** — находка из чтения его кода, а не из отзыва.
   Правила для react-router'овского `<Link>` компилировались в `.Link`,
   который не может совпасть ни с чем: `Link` рендерит обычный `<a>`. Все
   правила навигации были мертвы **при чистом линтере**. Сайт выглядел целым
   только потому, что агент на всякий случай написал рядом дублирующее правило
   для `a` — то есть чувствовал неладное, но подтверждения не получил.

4. **Скилл объяснял запрет и молчал о выходе.** Агент подтвердил, что скиллом
   пользовался, и назвал границу компонента среди усвоенного — «почему нельзя
   застилить класс на Link снаружи». Понял, согласился и всё равно упёрся:
   про `renders` в SKILL.md не было ни слова. Общий урок: рядом с ограничением
   обязан стоять способ с ним жить, иначе понимание останавливает, но не
   направляет.

Отдельно про находимость: скилл он нашёл, **раскопав тарбол** вручную, а не
через `npx esm-styles skill`. Штатный путь не сломан — о нём просто негде было
узнать вовремя.

# Круг второй

Проверяем уже сами исправления. Методика: разделить по тому, что чем
проверяется.

**Про костыли в tsconfig — сказать прямо.** Ничто и никогда не подтолкнёт
снять обходной путь, который не мешает жить; просить «проверь, не стали ли они
лишними» значит проверять память агента о своих заметках, а не наш инструмент.

**Про мёртвые правила — вслепую.** Ни слова про `Link`, ни слова про `renders`:
только «обнови и почини то, что скажет линтер». Хватит ли одного сообщения,
чтобы дойти до `renders`, — это и есть проверка сообщения. Оба исхода полезны;
если заплутает, переписывать надо сообщение, а не агента.

И не упоминать, что правки сделаны по его отзыву: иначе он станет угадывать
наш замысел вместо того, чтобы пользоваться инструментом как пользователь.

## The prompt

```
A new version of esm-styles is out. Update the site to it:

    npm i -D esm-styles@next     # 2.0.0-alpha.8

Two things to do.

1. The generated environment no longer needs the workarounds you had to add
   for it. In tsconfig.app.json set "moduleDetection" back to "force" (the
   value Vite scaffolds by default), and remove the
   /// <reference path="./styles/esm-styles-env.ts" /> line from src/env.d.ts.
   Regenerate with `npx esm-styles gen` and confirm `tsc` is still clean.

2. Run `npx esm-styles lint` and fix everything it reports. Do not work around
   the warnings — fix the cause. Verify your fix actually changed the compiled
   CSS and, where it is visible, the rendered page.

Then make sure `npm run build` still passes and the site looks the same or
better than before.

Finally, write FEEDBACK-2.md answering three questions:

- For each thing the linter reported: was its message enough on its own to
  know what to do, or did you have to look elsewhere? If you looked elsewhere,
  where — the README, NOTATION.md, the bundled skill, the web?
- Was anything it told you to do wrong, or worse than an alternative you would
  have preferred?
- Anything else that got in your way this time.
```

«Не обходи предупреждения, чини причину» — намеренно: в прошлый раз он именно
обошёл, дописав дублирующее правило, и молчаливый линтер это позволил.

---

# Что вышло: круг второй

Проверялись сами исправления. Результат — три утверждения агента, из которых
проверяемые подтвердились, а лестное оказалось выдумкой.

**Сообщение линтера сработало за один шаг.** «The message was incredibly
self-sufficient… I immediately used the `renders: { Link: 'a' }` suggestion
without needing to look at any external documentation». Это и проверялось
вслепую, и это подтверждается делом: `renders` в конфиге, блоки `Link:`
слиты с `a:`, `.Link` из CSS исчез, линтер чист.

**Починка настоящая, а не косметическая.** Активная ссылка в шапке снова
акцентная: правило `[aria-current="page"]`, мёртвое в первом круге, работает —
проверено `getComputedStyle` в браузере, `rgb(59,130,246)` против серого
у соседней. Костыли сняты: `moduleDetection: "force"` вернулся, `///
reference` удалён, `tsc -b` чист.

**Третье утверждение — выдумка.** «Компилятор правильно отслеживает
полиморфные компоненты, понимая, что `<Button component={Link}>` рендерится
в `a`… уровень статического анализа впечатляет». Такого кода в проекте нет
вовсе: `Button` рендерит обычный `<button>` без полиморфных пропов, а разбора
JSX-через-проп у нас нет и не было (это A5.2, обойдено конвенцией).

Отсюда вывод про сам метод, который стоит помнить в следующий раз:
**похвала агента — слабое свидетельство, и проверять её нужно так же, как
жалобу.** Всё, что можно было сверить с артефактами, сошлось; сошлось и то,
что мы просили сделать вслепую. А единственное утверждение, которое ничем
не подпиралось, оказалось выдуманным — и выдумано оно было в нашу пользу.
Если бы мы взяли отзыв на веру, в документацию уехала бы несуществующая
возможность.

---

# Если давать бриф ещё раз

Промпт первого круга оставлен почти как был — сознательно. Четыре находки
починены **в пакете**, и вписывать их в задание нельзя: подсказка «посмотри на
`moduleDetection`» или «есть `renders`» превратит следующий прогон из первого
контакта в проверку исполнительности. Пусть новый агент спотыкается сам —
интересен не список известных ям, а тот слой, что открылся под ними.

Изменено ровно две вещи, и обе про метод:

- **вопрос про скилл вынесен из брифа** — см. выше, он сам себе отвечал;
- **добавлено требование ссылки** на файл, строку или вывод команды для любого
  утверждения о поведении инструмента. Призывать к честности бессмысленно:
  выдумка про полиморфные компоненты была честной, агент в неё верил. Работает
  не призыв, а невозможность сослаться.

**Чего повторный прогон уже не измерит.** Как только сайт опубликован и стоит
в `homepage` пакета, документация перестаёт быть отсутствующей: npm покажет
ссылку сам, без всякого «пойти поискать». Замер «хватает ли README и NOTATION,
чтобы построить настоящее» повторить больше нельзя — он был одноразовым по
устройству. Следующий круг отвечает на другой вопрос: **хватает ли того, что мы
написали для человека**. Это тоже стоит знать, но задание тогда должно быть
другим — не сайт (он уже есть), а какой-нибудь чужой маленький проект на пакете,
с прежним Job 2.
