# Setting up esm-styles v2

Read this when wiring the compiler into a project, adding a floor, or touching
tokens and themes.

## Installation

```sh
npm i -D esm-styles@next
```

Node 23.6+ — the compiler executes `.ts` directly, both its own config and the
style modules. For the same reason the package that holds them must be ESM:
`"type": "module"` in the nearest `package.json`. Without it Node reads the
`.ts` config as CommonJS and fails on `export default` with an unhelpful
`Unexpected token 'export'`.

## The config

`esm-styles.config.ts`, all paths relative to the config's own folder:

```ts
import type { EsmStylesConfig } from 'esm-styles'

export default {
  basePath: '.',            // root of the markup; default is the config's folder
  stylesPath: './styles',   // where *.styles.ts live
  tokensPath: './tokens',   // where <mode>.<collection>.ts live
  outputPath: './css',      // where the CSS goes
  mainCssFile: 'styles.css',

  floors: [
    { name: 'global', include: 'global.styles.ts' },
    { name: 'components', include: 'components/' },
    { name: 'pages', include: 'pages/**' },
  ],

  shortcuts: {
    '@mobile': '@media (max-width: 767px)',
    // no '@dark'/'@light' here: the colorScheme collection derives them
  },

  collections: { … },
} satisfies EsmStylesConfig
```

## Floors

A floor is a declarative group of style files that becomes one CSS file wrapped
in its own `@layer`. Floor order is cascade order — which is why a later floor
beats an earlier one regardless of selector weight.

```ts
floors: [
  { name: 'defaults', include: 'defaults.styles.ts' },
  { name: 'components', include: 'components/*' },     // just this level
  { name: 'components-desktop',
    include: 'components/desktop/**',                   // and its subtree
    outputs: [{ path: 'public/css', minify: true }] },
]
```

- `include` without wildcards is a prefix (`'island/'` takes the whole
  subtree); with wildcards it is precise, which you need when floors nest
  inside one another.
- `outputs` lists every place the floor is emitted — the same floor can go
  minified into `public` (served by a conditional `<link>`) and readable next
  to the main file. `outputPath` / `minify` are shorthand for a single one.
- The main file declares the order of **all** layers, including those delivered
  separately. Without that, a layer arriving from a `<link>` would take its
  place in the cascade by load order rather than by design.
- `importFloors` overrides which floors the main file imports; by default it is
  those whose copy sits next to it.

Other knobs:

- `nestSelectors` (default on) — adjacent rules with a common prefix are
  written nested. Pure factoring: same selectors, same specificity, ~20%
  smaller. Turn off only for browsers older than Baseline 2023.
- `flatSpecificity` (default off) — wraps the ancestor chain in `:where()` so a
  rule weighs only its last step. Exact, but it defeats the prefix factoring
  above and costs size; measure before enabling.
- `timestamp` — emits a module with a number that changes **only** when the CSS
  changes, for `?v=` cache-busting.
- `renders: { Link: 'a' }` — declares the DOM root of a library component, so
  the skeleton can see through it.

## Tokens and collections

A collection is a set of design tokens with modes (light/dark, mobile/desktop).
Values live one module per mode, `tokens/<mode>.<collection>.ts`, pure data
with no imports — that is the exchange format with design tools.

```ts
collections: {
  theme: {
    colorScheme: true,        // light/dark axis: colours emitted via light-dark()
    modes: {
      light: { selector: '[data-theme="light"]' },   // first mode is the default
      dark: { selector: '[data-theme="dark"]' },
      twilight: { selector: '[data-theme="twilight"]', inherits: 'dark' },
    },
  },
  device: {
    modes: {
      mobile: {},                              // default, mobile-first
      desktop: { media: '(min-width: 768px)' },
    },
  },
}
```

Modes inherit by cascade: a mode stores and emits only its diffs from its
parent (the previous mode by default, or an explicit `inherits`).

A `colorScheme` collection also derives the shortcuts `'@light'` and `'@dark'`.
Don't write them in `shortcuts`: the derived ones cover both the theme chosen
by hand and the system one —

```css
:root[data-theme="dark"] .X { … }          /* and twilight, which inherits dark */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .X { … }
}
```

— while a hand-written `'@dark': '.dark'` (or `'@media (prefers-color-scheme:
dark)'`) covers only one of the two. The linter warns when one hides the other.

From this the compiler generates two things: `tokens.css` (the variables) and
`$`-reference modules (`$theme.ts`, `$device.ts`) which are **ambient globals**
— style files use `$theme.ink.mild` with no import, and hovering shows the
value in every mode.

## Commands

```sh
esm-styles build [config]    # everything: references, types, CSS, diagnostics
esm-styles watch [config]    # the same, continuously
esm-styles gen   [config]    # only the $-references and esm-styles-env.ts
esm-styles css   [config]    # only the CSS
esm-styles lint  [config]    # only the warnings (--all adds the weak signals)
esm-styles migrate <dir>     # v1 .styles.mjs → v2 .styles.ts
esm-styles skill [dir]       # link this skill into .claude/skills (--global)
```

`esm-styles-env.ts` — the generated environment: the `Markup` skeletons, the
`$`-globals, the types. It is generated, never edited by hand, and it must be
regenerated whenever markup changes, which is what `watch` is for.

## Vite

```ts
import { esmStyles } from 'esm-styles/vite'

export default defineConfig({
  plugins: [esmStyles({ config: './esm-styles.config.ts' })],
})
```

Keeps the compiler inside the dev server (no second `watch` process) and
reloads the page when the CSS changes. The reload matters for floors emitted
into `public`, which Vite does not watch; floors the page imports as modules
are updated by Vite itself.

## Diagnostics in the editor

```json
{
  "compilerOptions": {
    "plugins": [{ "name": "esm-styles/plugin", "config": "./esm-styles.config.ts" }]
  }
}
```

Warnings appear as you type, and keys are coloured by meaning. Add the plugin
to **every** tsconfig that owns relevant files — often both the app's and the
styles folder's.

The editor must run the **project's** TypeScript: plugins are looked up next to
the running tsserver, and the copy bundled with the editor never reaches the
project's `node_modules`. In VSCode: "TypeScript: Select TypeScript Version" →
"Use Workspace Version".
