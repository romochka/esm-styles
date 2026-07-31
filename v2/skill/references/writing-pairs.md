# Writing a pair

Read this when you are creating a component, or writing styles for one that has
none yet. For a small edit to an existing style, the grammar in SKILL.md is
enough.

## The order of work

**Markup first, styles second.** Not because it is tidier, but because the
compiler reads the markup to build selectors: until the `.tsx` exists, there is
no `Markup.X` to write styles against, and the styles file will not typecheck.

1. Write the component with honest, semantic markup.
2. Run `esm-styles gen` (or have `watch` / the Vite plugin running) — this
   generates the skeletons.
3. Write `component.styles.ts` next to it, `satisfies StyleOf<Markup.Name>`.
4. Run `esm-styles lint` and read what it says.

## Honest markup

This is the part that decides how good the styles can be, and it is the part
an agent is most likely to rush.

The compiler addresses elements by **tag path** — `article > header > h1`. That
works beautifully when the markup describes what things are, and collapses when
everything is a `div`, because then the only way to address anything is to
invent a class for it.

```tsx
// ❌ nothing can be addressed without inventing names
<div className="card">
  <div className="card-header">
    <div className="card-title">{title}</div>
  </div>
  <div className="card-body">{text}</div>
</div>

// ✅ the tree is the address
<article className="Card">
  <header><h1>{title}</h1></header>
  <p>{text}</p>
</article>
```

The second version needs exactly one class — the component's own name — and its
styles read as `header > h1`, `p`. The first needs four classes that say the
same thing the tags already said.

Reach for a class when the element has a **state or a variant**
(`urgent`, `compact`, `isLoading`, `selected`), or when several sibling
elements of the same tag genuinely differ in role. Not to give an element a
name it already has.

### The wrapper you were about to add

The `div` that groups two or three elements "so they can be laid out together"
is the most common way honest markup starts to rot. Before adding one, three
questions in order:

**Does the group mean something?** Then it has an element. A heading with its
subtitle is a `header`; a set of related controls is a `fieldset`; an image
with its caption is a `figure`; a self-contained block is a `section`; a list
of pairs is a `dl`. The element names the group, and no class is needed.

**Can the layout absorb it?** Very often the wrapper exists only to be a flex
or grid item. Modern layout does not need it: give the parent
`grid-template-areas` and place children directly, or use `display: contents`
on a group that must exist in the DOM for other reasons. One less element is
one less thing to name, address and keep in sync.

**If it genuinely has to stay** — a scroll container, a positioning context, a
transform boundary — leave it a bare `div` and do not name it. The compiler
addresses it by path: `div: { … }` is a perfectly good key when it is the only
`div` among its siblings. A class like `info` or `wrapper` adds a name that
says nothing the position did not already say.

```tsx
// ❌ a wrapper that means nothing, wearing a name that means nothing
<article className="ProductCard">
  <img … />
  <div className="info">
    <h3>{name}</h3>
    <p className="price">{price}</p>
  </div>
</article>

// ✅ the group means something, so it has an element
<article className="ProductCard">
  <img … />
  <header>
    <h3>{name}</h3>
    <data value={price}>{price}</data>
  </header>
</article>
```

Semantic elements worth remembering, because they remove classes:
`article`, `section`, `header`, `footer`, `main`, `aside`, `nav`, `figure`,
`figcaption`, `time`, `address`, `dialog`, `details`/`summary`, `ul`/`li`,
`dl`/`dt`/`dd`, `h1`–`h6`, `blockquote`, `label`, `fieldset`.

## Where a component ends

A component's styles cover **its own markup, down to the next component**. The
child's insides belong to the child's pair.

```tsx
<article className="Card">
  <Byline {...author} />     // a boundary: Byline has its own pair
</article>
```

```ts
export const Card = {
  Byline: { marginBlockStart: '-0.5rem' },   // ✅ position it
  // Byline: { img: {…} }                    // ❌ that is Byline's business
} satisfies StyleOf<Markup.Card>
```

If you want a child to look different in this context, give it a prop
(`<Byline compact />`) and put the variant in the child's styles. That keeps
one rule true: to find out why something looks the way it does, you open one
file.

This holds for **your** components, whose root carries their name as a class.
A component from a library does not do that, so `Link: {…}` compiles to `.Link`
and matches nothing — declare it in the config instead
(`renders: { Link: 'a' }`), which makes it transparent, and style the tag it
renders. See the grammar in SKILL.md.

A component becomes a boundary by carrying a class with its own name
(`className="Byline"` or `cl('Byline', …)`). A helper component without such a
class is **transparent**: its markup is spliced into the owner's skeleton at
the point of use, and the owner styles it as its own. That is the way to split
a big component without splitting its styles.

## Naming

- The component's own class is **PascalCase and equal to its name**: `Card`,
  `Byline`. That is what makes it a boundary and the anchor of every selector.
- State and variant classes are **camelCase** in code and reach the DOM in
  kebab form — pass them through `cl`'s object form and this is automatic.
- The style export must be named exactly like the component; the linter says so
  if it drifts.

## Reusing fragments

Repeated blocks are ordinary objects — extract and reuse them:

```ts
const control = {
  border: 'none',
  padding: '0.5rem',
  ':hover': { opacity: 0.8 },
}

export const Card = {
  button: control,
  a: control,
} satisfies StyleOf<Markup.Card>
```

Repeating a fragment usually costs nothing in the output: rules with identical
declarations that end up next to each other are merged into one selector list,
and siblings sharing a fragment do end up next to each other.

```css
article.Card > button, article.Card > a { border: none; padding: 0.5rem }
```

It is not a guarantee — a rule in between keeps them apart — so extract a
fragment because it names one shared idea, not to save bytes.

If a fragment lives in another file, annotate it with the node it describes —
the node type itself, not wrapped in `StyleOf`:

```ts
export const cardFooter = {
  a: { textDecoration: 'none' },
} satisfies Markup.Card.footer
```

Then it is checked where it is written, not only where it is used. The path may
be shortened the same way as in styles (`Markup.Story.h1` when there is only
one `h1` under the component).

What does **not** work as reuse is a factory that computes a style from
arguments. If a value needs to vary, let it vary through a CSS variable — the
cascade carries it down, and no function call is needed:

```ts
export const Card = {
  '--card-gap': '1rem',
  gap: 'var(--card-gap)',
  compact: { '--card-gap': '0.5rem' },
} satisfies StyleOf<Markup.Card>
```

## A worked example

The task: a story card with an urgent state, a compact variant, and an author
line that is its own component.

```tsx
// story.tsx
export const Story = ({ title, snippet, author, compact, urgent }: Props) => (
  <article className={cl('Story', { compact, urgent })}>
    <header>
      <h1>{title}</h1>
    </header>
    <Byline {...author} />
    <main>
      <p>{snippet}</p>
    </main>
  </article>
)
```

```ts
// story.styles.ts
export const Story = {
  display: 'flex',
  flexDirection: 'column',
  gap: '1rem',

  header: {
    h1: { fontSize: '2rem', lineHeight: 1.15 },
  },

  Byline: { marginBlockStart: '-0.5rem' },

  main: {
    p: { color: $theme.ink.mild },
  },

  urgent: {
    header: { h1: { color: $theme.accent } },
  },

  compact: {
    flexDirection: 'row',
    gap: '1.5rem',
    header: { h1: { fontSize: '1.2rem' } },
    Byline: { display: 'none' },
  },

  '@mobile': {
    gap: '0.75rem',
  },
} satisfies StyleOf<Markup.Story>
```

Note what is absent: no class on `header`, `h1`, `main` or `p` — the tree
addresses them. `urgent` and `compact` are states, and nesting inside them
re-states the same tree, which is exactly how a variant reads.

## Before you call it done

- `esm-styles lint` — is anything unstyled that should not be? Does every key
  correspond to real markup?
- Are there classes in the markup that exist only for styling and could be a
  tag instead?
- Does any rule reach into a child component?
- Does every state class come from a prop, so the pair `prop → class → key`
  stays visible end to end?
