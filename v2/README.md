# esm-styles v2

A seeing CSS compiler. The pair `component.tsx` + `component.styles.ts` is
an indivisible unit: the compiler reads the component's markup and builds
precise selectors, types and diagnostics out of it.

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

A key is decided by its value: a primitive is a CSS property, an object is
structure. A tag is a direct child, camelCase is a class on the current
element, PascalCase is the boundary of a child component. The full notation
with its rationale is in [NOTATION.md](./NOTATION.md).

Русская версия — [README.ru.md](./README.ru.md).

## Installation

```sh
npm i -D esm-styles@next
```

Node 23.6+ is required: the compiler executes `.ts` directly — both its own
config and the style modules.

## Commands

```sh
esm-styles build [config]    # everything at once: reference modules, types, CSS, diagnostics
esm-styles watch [config]    # the same, continuously
esm-styles gen   [config]    # only the reference modules and esm-styles-env.ts
esm-styles css   [config]    # only the CSS, floor by floor
esm-styles lint  [config]    # only the warnings (--all — the weak signals too)
esm-styles migrate <from>    # v1 .styles.mjs → v2 .styles.ts
```

## Vite

The plugin keeps the compiler inside the dev server — no second process
with `watch` is needed — and reloads the page when the CSS has changed:

```ts
import { defineConfig } from 'vite'
import { esmStyles } from 'esm-styles/vite'

export default defineConfig({ plugins: [esmStyles()] })
```

The reload is needed for exactly those floors that go into `public`: Vite
does not watch public for HMR. Floors that the page imports as modules are
updated by Vite itself, without a reload. A markup edit that does not change
the CSS does not touch the page at all.

## Diagnostics in the editor

The language service plugin shows warnings as you type and colors keys by
their meaning — property, tag, class, component boundary:

```json
{
  "compilerOptions": {
    "plugins": [{ "name": "esm-styles/plugin", "config": "./esm-styles.config.ts" }]
  }
}
```

The editor must run the **project's TypeScript**: plugins are looked up next
to the running tsserver, and the one bundled with the editor does not reach
the project's `node_modules`. In VSCode: "TypeScript: Select TypeScript
Version" → "Use Workspace Version".

## The skill for agents

The package ships an Agent Skill that teaches this notation — the grammar for
quick edits, and how to design a pair when writing a new component. npm does
not install skills, so link it once:

```sh
npx esm-styles skill            # into this project's .claude/skills — commit it
npx esm-styles skill --global   # into ~/.claude/skills for every project
```

## Status

Alpha. The notation is settled and proven on a production project, but the
public API may still move. It is installed under the `next` tag; `latest`
still points at v1 (`0.4.x`), which is incompatible with this version.
