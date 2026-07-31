# esm-styles v2

Зрячий CSS-компилятор. Пара `компонент.tsx` + `компонент.styles.ts` —
неделимая единица: компилятор читает разметку компонента и из неё строит
точные селекторы, типы и диагностику.

```ts
// card.tsx
export const Card = ({ urgent }: { urgent: boolean }) => (
  <article className={cl('Card', { urgent })}>
    <header><h1>заголовок</h1></header>
  </article>
)
```

```ts
// card.styles.ts
export const Card = {
  display: 'flex',
  urgent: { color: $theme.accent },
  header: { h1: { fontSize: '2rem' } },
} satisfies StyleOf<Markup.Card>
```

```css
article.Card { display: flex }
article.Card.urgent { color: var(--theme-accent) }
article.Card > header > h1 { font-size: 2rem }
```

Ключ решается значением: примитив — CSS-свойство, объект — структура.
Тег — прямой ребёнок, camelCase — класс на текущем элементе, PascalCase —
граница дочернего компонента. Полная нотация с обоснованиями — в
[NOTATION.md](./NOTATION.md).

Основная версия для npm — английская: [README.md](./README.md).

## Установка

```sh
npm i -D esm-styles@next
```

Нужен Node 23.6+: компилятор исполняет `.ts` напрямую — и свой конфиг,
и модули стилей.

## Команды

```sh
esm-styles build [конфиг]    # всё разом: справочники, типы, CSS, диагностика
esm-styles watch [конфиг]    # то же непрерывно
esm-styles gen   [конфиг]    # только справочники и esm-styles-env.ts
esm-styles css   [конфиг]    # только CSS по этажам
esm-styles lint  [конфиг]    # только жёлтое (--all — и слабые сигналы)
esm-styles migrate <из>      # v1 .styles.mjs → v2 .styles.ts
```

## Vite

Плагин держит компилятор внутри dev-сервера — второй процесс с `watch`
не нужен — и перезагружает страницу, когда CSS изменился:

```ts
import { defineConfig } from 'vite'
import { esmStyles } from 'esm-styles/vite'

export default defineConfig({ plugins: [esmStyles()] })
```

Перезагрузка нужна ровно для тех этажей, что уходят в `public`: Vite
за public для HMR не следит. Этажи, которые страница импортирует как
модули, Vite обновляет сам, без перезагрузки. Правка разметки, не меняющая
CSS, страницу не трогает вовсе.

## Диагностика в редакторе

Плагин языковой службы показывает жёлтое по мере набора и красит ключи
по смыслу — свойство, тег, класс, граница компонента:

```json
{
  "compilerOptions": {
    "plugins": [{ "name": "esm-styles/plugin", "config": "./esm-styles.config.ts" }]
  }
}
```

Редактор должен запускать **TypeScript проекта**: плагины ищутся рядом
с запущенным tsserver'ом, а встроенный в редактор до `node_modules` проекта
не дотягивается. В VSCode — «TypeScript: Select TypeScript Version» →
«Use Workspace Version».

## Статус

Альфа. Нотация зафиксирована и проверена на боевом проекте, но публичный
API ещё может двигаться. Ставится по тегу `next`; `latest` пока указывает
на v1 (`0.4.x`), несовместимую с этой версией.
