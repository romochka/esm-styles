---
name: esm-styles-v2
description: |
  Writing styles with esm-styles v2 — a seeing CSS compiler where a component
  and its styles form a pair (`card.tsx` + `card.styles.ts`) and selectors are
  compiled from the real markup. Use this skill whenever you touch a
  `*.styles.ts` file, an `esm-styles.config.ts`, a `Markup.*` type, a
  `satisfies StyleOf<…>` or `satisfies GlobalStyle` annotation, or whenever the
  project has esm-styles v2 installed and the task is about how something looks
  — colors, spacing, layout, hover states, dark theme, responsive behaviour —
  even if the user never says "esm-styles". Also use it when adding a component
  to such a project, since the component and its styles are written together.
  This notation is NOT Tailwind, NOT SCSS and NOT styled-components: there are
  no utility classes, no `&`, and nesting means the markup tree, not string
  concatenation. For v1 projects (`.styles.mjs`, `esm-styles.config.js`) use
  the `esm-styles` skill instead.
---

# esm-styles v2

A component and its styles are one unit — a **pair**:

```
card.tsx          the markup
card.styles.ts    the styles for exactly that markup
```

The compiler reads the `.tsx`, builds a skeleton of the element tree, and
compiles exact selectors from it. So the styles file is not a stylesheet that
happens to mention class names — it is a **portrait of the markup**. Nesting of
keys repeats nesting of elements.

That is also why you get real diagnostics: a key that does not correspond to
anything in the markup is reported, because the compiler knows the markup.

## Start here

**Editing an existing style** — changing a colour, adding a hover, fixing
spacing? Everything you need is in [The grammar](#the-grammar) below. Do not
read anything else; it is a five-minute job and the rest of this skill is
about designing new markup.

**Writing a new component, or a new pair for an existing one?** Read
[references/writing-pairs.md](references/writing-pairs.md) first. The order of
work matters: honest markup first, styles second. Skipping that produces
`div`-soup that no notation can save.

**Setting up the compiler, floors, tokens, themes?** →
[references/config.md](references/config.md).

## The grammar

What a key *is*, is decided by its **value**: a primitive is a CSS property,
an object is structure.

```ts
color: 'green'                    // property
color: { borderColor: 'orange' }  // the class .color
```

| Key | Means | Compiles to |
|---|---|---|
| `header`, `h1`, `img` — a tag | **direct child** (the compiler restores the path from the markup) | `header > h1` |
| `urgent`, `sideContent` — camelCase | a **class on the current element**; kebab-case in CSS | `.urgent`, `.side-content` |
| `Byline` — PascalCase | **boundary of a child component**, an element below | ` .Byline` |
| `':hover'`, `'::before'` | pseudo on the current element | `:hover` |
| `'[disabled]'` | attribute on the current element | `[disabled]` |
| `'@media (…)'`, `'@mobile'`, `'@dark'` | at-rule, or a shortcut: from the config, or `@light`/`@dark` from the `colorScheme` collection (manual and system theme at once) | wraps the block |
| `'.title'` | a class whose name is also a tag — the dot is what makes it a class | `.title` |
| `'> div'` | explicit child | `> div` |
| `' .tools'` | explicit descendant — a leading space, as in CSS | ` .tools` |
| `'+ p'`, `'~ aside'` | sibling of the current element | `+ p` |
| `'main, aside'` | comma key — every combination | two selectors |

A complete pair, and everything above in one place:

```tsx
// card.tsx
export const Card = ({ urgent }: { urgent: boolean }) => (
  <article className={cl('Card', { urgent })}>
    <header><h1>{title}</h1></header>
    <Byline {...author} />
    <footer><a href={link}>Read more</a></footer>
  </article>
)
```

```ts
// card.styles.ts
export const Card = {
  display: 'flex',                    // properties of the root itself
  gap: '1rem',

  urgent: { borderColor: 'red' },     // class on the root → article.Card.urgent

  header: {                           // → article.Card > header
    h1: { fontSize: '2rem' },         // → article.Card > header > h1
  },

  Byline: { marginBlockStart: '-0.5rem' },  // → article.Card .Byline

  footer: {
    a: {
      textDecoration: 'none',
      ':hover': { textDecoration: 'underline' },
    },
  },
} satisfies StyleOf<Markup.Card>
```

Five rules behind that:

1. **The export is the root.** There is no key for the outer `<article>` — the
   compiler knows its tag from the markup and writes `article.Card` itself.
   The export name must equal the component name.
2. **A tag is always a direct child.** Depth is restored from the markup only:
   if `h1` sits under `header`, you may write `h1` at the top and the compiler
   finds the path — but where it cannot see markup, `a: { b: {} }` means
   `a > b` and nothing else.
3. **A class is always on the current element.** Never a descendant. This holds
   everywhere, including inside global styles.
4. **PascalCase is someone else's component.** You may position it
   (`margin`, `gridArea`, `order`) but never style inside it — that belongs to
   its own pair. Reaching inside is an error, not a warning. A context
   provider is the exception that is not one: `<Ctx value>` or
   `<Ctx.Provider>` renders no DOM, so what it wraps counts as children of
   its parent — `main: { Issue: … }` with `<main><Ctx value><Issue/></Ctx></main>`.
5. **The combinator is yours to write.** Want a descendant? `' .x'` with a
   leading space. Want to skip a level explicitly? `'> div'`.

### Components from libraries

A PascalCase key compiles to `.Name`, and that only matches if the component
puts the class `Name` on its own root. Your own pairs do. A library component —
react-router's `<Link>`, a design-system `<Button>` — does not, so the rule
compiles and matches nothing:

```ts
nav: { Link: { color: 'red' } }   // → nav > .Link — matches nothing
```

Three ways out, in order of preference:

```ts
// 1. the config, when the component's DOM root is known and it forwards
//    className and children — then it becomes transparent and you style the tag
renders: { Link: 'a', NavLink: 'a' }   // in esm-styles.config.ts
nav: { a: { color: 'red' } }           // → nav > a

// 2. put the class on it where it is used — now .Link is real
<Link className="Link" to="/">        // in the markup
```

3. If neither fits, the component owns its looks and you position it from
outside only (`margin`, `gridArea`) — which is the same rule as for your own
components.

The linter reports this case, so you will not ship the dead version by
accident.

## Do not name a class after a tag

`title`, `header`, `label`, `main`, `time`, `address` are tags. A bare key with
such a name is read as an element — even when the current element carries a
class of that name — so a class called `title` has to be written
`'.title'` forever after — and every reader has to stop and work out which of
the two you meant.

Give the class a name that says something the tag does not: not `title` but
`lead`, not `header` but `masthead`. The dot form exists for markup you did not
write and cannot rename; in your own components it is a smell.

(A class whose name matches a CSS property — `outline`, `content`, `filter` —
is not ambiguous to the compiler: a primitive is the property, an object is the
class. The linter still suggests the quoted form there, because a human reading
`outline: {…}` has to look at the value to know which it is.)

## cl — building className

`cl` ships with the package (`import { cl } from 'esm-styles/cl'`) and is worth
using for one specific reason: **the object form puts class names in the source
where the compiler can see them.**

```tsx
cl('Card', { urgent, compact })   // ✅ the compiler knows urgent and compact:
                                  //    they autocomplete, typos go red
cl('Card', variant)               // the value is unknown at compile time — the
                                  //    node's class list opens up, and the
                                  //    compiler stops checking classes here
```

It also converts keys to the kebab form the CSS expects (see below); strings
written by hand do not get that conversion. Values behave as you would expect:
`false`/`undefined` drop out, and a string value is used as the class
(`{ size: 'large' }` → `large`).

Any `clsx`/`classnames` works for the compiler too — it reads the shape, not the
function. `cl` is simply the one that also handles the naming contract.

## Class names live in two forms

`sideContent` in code, `.side-content` in CSS — so the **kebab form is what
must reach the DOM**:

```tsx
<div className={cl('Card', { isLoading })} />   // ✅ cl converts the key
<div className="side-content" />                 // ✅ written kebab by hand
<div className="isLoading" />                    // ❌ CSS will look for .is-loading
```

The linter catches the third case. Use the object form of `cl` for anything
driven by a prop — then the class names are visible in the source, so they
autocomplete and typos go red.

## Things that do not work here

These are habits from other tools. They compile into nothing, or into garbage:

```ts
'&:hover': {…}      // ❌ no ampersands. Write ':hover'
'&.active': {…}     // ❌ write  active: {…}
__title: {…}        // ❌ v1 syntax, an error now. Write  ' .title'  or nest properly
className="p-4 flex items-center"   // ❌ no utility classes — write the properties
```

And three habits worth unlearning even though they compile:

- **A class for every element.** You have the tree; use it. `header > h1` needs
  no class on the `h1`. Classes are for *states and variants* (`urgent`,
  `compact`, `isLoading`), not for addressing.
- **The wrapper `div` "just to group these two".** Usually the group means
  something and has an element (`header`, `section`, `figure`, `fieldset`), or
  the parent's grid can place the children directly and the wrapper is not
  needed at all. If it truly must stay, leave it a bare `div` — the compiler
  addresses it by path, so it needs no class.
- **`div` for everything.** The compiler builds selectors out of tags, so
  semantic markup makes both the HTML and the styles readable: `article > header
  > h1` says what it is; `div > div > div` says nothing and forces you back into
  inventing class names.
- **Utility classes** (`padding-x-4`, `text-sm`). Write the property. A style
  that says `paddingInline: '1rem'` is a fact about this component; a utility
  class is a fact about nothing.

## Values

Written as-is. No magic units, no automatic quoting:

```ts
lineHeight: 1.15          // → line-height: 1.15
width: '10rem'            // → width: 10rem   (units are yours)
zIndex: 5                 // → z-index: 5
content: '""'             // → content: ""    (quote it yourself; '' also works)
color: $theme.ink.mild    // → color: var(--theme-ink-mild)
```

Design tokens come from `$`-globals (`$theme`, `$device`, …). They are ambient
— **no imports in style files**. To find out what tokens exist and what they
are worth, open the generated `$theme.ts` in the styles folder: every token
carries a JSDoc line with its value in each mode.

## Where things go

- A rule about **your own markup** → the pair's style file.
- A rule about **markup you do not own** (a library's DOM, a CMS fragment, the
  page chrome that belongs to no component) → an export
  `satisfies GlobalStyle`. There, nesting means descendant, because there is no
  skeleton to walk.
- A rule about **a child component's insides** → its own pair. If you feel the
  need to reach in, the child needs a prop (`<Card compact>`), and the variant
  lives in the child's styles.

## Check your work

```sh
esm-styles lint       # what the types cannot say: keys that match no markup,
                      # ambiguous paths, classes with no rules
esm-styles build      # types, CSS and diagnostics in one go
```

In the editor the same warnings appear as you type if the language-service
plugin is enabled, and keys are coloured by meaning — property, tag, class,
boundary. If a `Markup.X` type does not exist yet, run `esm-styles gen`
(or start the watcher): the skeletons are generated from the `.tsx`, so the
markup must exist before its styles typecheck.

The full notation, with the reasoning behind every rule, is in the package:
`NOTATION.md`.
