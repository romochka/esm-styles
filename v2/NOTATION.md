# esm-styles v2 — notation

> Translated from [NOTATION.ru.md](./NOTATION.ru.md), the canonical version.
> If the two disagree, the Russian one is right.

Fixed on 2026-07-23, refined in the field. The living illustration is an
imaginary application in `v2/dream/`; the field test is the truestory migration.

The spec comes first: the implementation is fitted to it, not the other way
round. But the rules here were not invented at a desk — almost every
refinement came out of practice, and if the text disagrees with the compiler,
that is a bug in one of the two, not "how it historically ended up".

## Principle

The pair `component.tsx` + `component.styles.ts` is the indivisible unit of
compilation. The compiler is **seeing**: it reads the component's markup and
uses it to compile exact selectors and to produce diagnostics.
A style is a portrait of the markup: the nesting of keys repeats the tree of
elements.

Seeing does not mean all-knowing. Markup cannot always be read in full: class
names are sometimes computed, content can arrive from markdown, the root can
come from someone else's library. So strictness is **a property of a node, not
of the system**: the compiler is strict where it sees, and silently backs off
where it does not, declaring its own blindness. Demanding omniscience would
mean piling exceptions into the compiler and fining the author for them; we do
not do that.

Two words run through the whole document. **Red** is a tsc error — the compiler
is certain and refuses to proceed. **Yellow** is a linter warning — a statement
about markup, which always means "as far as I could see it". Where the line
between them falls, and why, is the subject of [Diagnostics](#diagnostics).

## Grammar of keys

What a key is, is decided by its **value**: a primitive is a CSS property, an
object is structure (an element, a class, a boundary, a special key).
Namesakes are legal and are told apart by the same rule:

```ts
color: 'green'                    // property
color: { borderColor: 'orange' }  // the .color class
```

| Key | Meaning | Example → CSS |
|---|---|---|
| tag name | **direct child** (the path is recovered from the skeleton) | `header: { h1: {…} }` → `header > h1` |
| camelCase (not a tag) | a class **on the current element**, kebab-case in CSS | `a: { active: {…} }` → `a.active`; `sideContent` → `.side-content` |
| PascalCase | boundary of a child component — **an element below**, its place is looked up in the skeleton | `Byline: {…}` → `> .Byline`, `> main > .Byline` or ` .Byline` |
| `':…'`, `'::…'` | pseudo-class / pseudo-element on the current element | `':hover'`, `'::before'` |
| `'[…]'` | attribute on the current element | `'[disabled]'` |
| `'@…'` | at-rule or a shortcut from the config | `'@media (…)'`, `'@mobile'` |
| `'.name'` | a class that is a namesake of a tag or of a CSS property (rare) | `'.button'`, `'.outline'` |
| `'> x'` | explicit child (the skeleton is not lost this time) | `'> div'` |
| `' x'`, `' .x'` | explicit descendant — a space, as in CSS | `' .tools'` |
| `'+ x'`, `'~ x'` | sibling of the current element; the sibling's markup is not checked | `'+ .members'` |

Underscores `_x` and `__x` are legacy v1, and the linter calls them an
**error**: in v2 they mean nothing and compile into a meaningless selector.
A shift downwards is expressed by the tree or by an explicit combinator
(`' .x'` instead of `__x`), and name collisions are settled by the dot
(`'.x'`).

**A class is always on the current element. There are no exceptions.** This
rule does not depend on whether we know the tree or not: after `'> a'`, past
someone else's component boundary, on a tag outside the skeleton, in a content
zone, in global styles — everywhere a bare camelCase means "a class here":

```ts
a: { textDecoration: 'none', b: {…}, c: {…} }
// a { text-decoration: none }
// a > b   — a tag, so an element
// a.c     — not a tag, so a class on THIS element
```

**A tag is a direct child. Also always.** The compiler does not guess at depth:
it either recovers the path from the skeleton (the shortcut path `ul: { a }`
with markup `ul > li > a` gives `ul > li > a` — because it KNOWS this), or
takes what is written. Where there is no skeleton — a content zone, global
styles, past someone else's component boundary — `a: { b: {…} }` means
`a > b`, and nothing else.

This makes the notation verbose: `prose: { p: {…}, blockquote: { p: {…} } }`
instead of a single `p`. That is the intent — redundant but unambiguous, and
read the same way by a human and by an agent. Shortening long chains will be
the job of post-processing, not of the compiler's guesswork.

**The combinator is written by the author.** A key that starts with a
combinator is glued on by the compiler as is: `' .tools'` (descendant),
`'> div'` (child), `'+ p'` / `'~ aside'` (siblings). An explicit `'> div'`
does **not blind** the compiler: if such a child exists in the skeleton,
checking carries on further inside.

**A ready-made selector** — a key with any non-identifier character — goes
into CSS as written: `'h2.highlight'`, `'path.underscore'`, `':is(a, button)'`,
`' .x:nth-child(2):not(:has(a)) > .y:hover'`. The compiler neither parses nor
checks it: this is the way to say "I will take it from here". The only thing
it does is tie it to the current element by the same rule: your own combinator
is respected, and without one a `>` is inserted.

In the types such a key shows up as `Style`: property values inside are
checked, structure is not. For the types to accept it, it must start with a
combinator, `.`, `:`, `[`, or be a tag — that is, fall into one of the
`SpecialKeys` patterns. An arbitrary string like `'div.x span'` stays an
unknown key for the types and goes red; write `' div.x span'` and the meaning
is the same while the types are happy.

Careful with classes that are namesakes of tags: `title`, `header`, `label`
are tags, and a bare key will be read as an element — even when the current
element carries a class of that name. A class needs the dot: `'.title'` (on the
current element) or `' .title'` (a descendant).

Better still, do not name classes after tags at all. The dot saves the parse
but not the reader: `'.title'` next to `title` makes everyone decide, every
time, which one is meant. In your own markup you can always pick another name;
the quoted form is for markup you did not write and cannot rename.

## The root

The export **is** the root node — there is no separate vertex carrying the
root tag:

```ts
export const Story = {
  display: 'flex',        // root properties
  urgent: { … },          // a class on the root
  header: { h1: { … } },  // children
} satisfies StyleOf<Markup.Story>
```

The compiler knows the root's tag from the markup and inserts it itself →
`article.Story`. There is no point repeating it in the style: that was
redundancy which could drift apart from the markup and needed red of its own.
There is no assertion — so there is nothing to be wrong. The tag is visible on
hover over `Markup.Story` (the generator puts a JSDoc
`<article className="Story">` with the file path into the skeleton).

**Which element counts as the root.** The compiler walks the markup top to
bottom looking for the level at which the class named after the component
appears. Everything above the element it finds — wrappers, providers, other
people's components — does not matter: **selectors only look down**, so
someone else's markup above us is not in our way.

```tsx
<SourcesProvider>            // none of our business what it renders
  <section className="Serp">   // ← the root: section.Serp
```

The level must carry **exactly one** bearer of the class. Two on one level
means there is no root, because which of them starts the tree is known only to
the author:

```tsx
<div>
  <section className="Card" />   // two bearers on one level —
  <footer className="Card" />    // there will be no typing
</div>
```

A bearer below the root is no obstacle: it is already inside the tree.

**A tag in the selector — where it is justified.** The bearer is the only one
and its tag is known → `article.Story`. Otherwise → `.Story`: still correct,
just less precise. That happens in three cases:

- a polymorphic root (`href ? <a> : <button>`, both with the class `Btn`) —
  the branches of one place merge into a single skeleton, and the selector
  is `.Btn`;
- the tag arrives as a prop (`as: Component = 'section'`) — the tree beneath
  it is known and checked, only the tag name is not;
- the class is handed to a wrapper (`<Resizer className="Island">`). The class
  lands on the wrapper's root, and our markup goes into its `{children}` —
  so between `.Island` and our own first element there are as many levels as
  the wrapper puts there. The tag belongs to the wrapper (and often arrives
  as its own `as` prop), so it does not go into the selector.

  If the wrapper is **from the project**, its markup is known: the compiler
  takes its skeleton, splices our markup into the `{children}` slot, and the
  path is restored in full — `.Island > div > section > …`, checked like any
  other. Nothing is guessed and nothing is looked up: the levels are read from
  the wrapper, downwards, as always.

If the wrapper is a library component, or has no `{children}`, or the place
holds several different wrappers (`cond ? <A> : <B>`) — the tree really is
unknowable, and then **the root is declared open**: the selector is `.Island`,
there is no tree, and the linter makes no structural claims. The grammar stays
ordinary though — a tag is still a direct child, a class is still on the
current element; property values are checked.
(This is not a content zone: there the keys describe someone else's markup
inside, here they describe our own, just at an unknown depth.)

Even that is not a defeat but the author's choice: it is enough to stop handing
the class outside (`<Resizer><section className="Island">…`), and typing comes
back on its own, without a single change in the compiler.

## Paths and shortcuts

Key nesting is a path in the tree of the component's **own** markup.
The compiler unfolds it into an exact selector with `>`.
Intermediate levels may be omitted if the path is unambiguous:

```ts
ul: { a: {…} }   // markup ul > li > a  →  selector ul > li > a
```

An ambiguous shortcut (several paths) is a "make the path precise" warning,
and all the matches are compiled. A non-existent path is a warning too: it is
an assertion about the markup, not about CSS, and the price of the mistake is
a dead rule, not a breakage. The compiler emits what is written (`> aside`)
without trying to guess the depth. Path search does not cross PascalCase
boundaries.

The precision of the types follows the exact path: at every step of nesting,
autocomplete knows the children of the current node. A shortcut jump is a form
for convenience: there is no exact type behind it, and further on comes a
**free node** (as in a content zone). Which means the structure past a jump is
handled by the linter, while CSS properties stay checkable and
autocompletable: names are held by the linter (in red), values by tsc.
Layer 1 is lost nowhere — otherwise a jump would silently switch off half the
checks.

The same goes past an explicit combinator (`'> x'`, `' .x'`, `'+ x'`): where
it leads is known to the author, not to the skeleton.

## Component boundaries

**PascalCase is always an element below, never a class on the current one.**
A component by definition lives under whoever placed it, so a boundary key is
looked up in the skeleton the same way a tag is: used here — a direct child
(`> .Byline`), used deeper — the exact chain (`> main > .Byline`), not found
anywhere — a descendant (` .Byline`), because the author knows more than we
do. In the last case the linter gives yellow — yellow meaning a linter
warning, as against tsc's red.

Something useful follows from this: the key's place in the object does not
have to repeat the depth. `Island: { Edition: {…} }` and
`Island: { div: { section: { Edition: {…} } } }` will give one and the same
correct selector if the skeleton knows where `Edition` stands; and if it does
not (the root is handed to someone else's component) — both will give a
descendant.

A PascalCase key can be positioned (`marginTop`, `order`, grid placement), but
you cannot go inside it — the innards belong to the component's own file.
A parent that wants to change the look of a child asks for a variant through a
prop (`<Story compact>`), and the variant lives in the child's styles.

Going inside is **red**, not yellow (the spec first promised yellow). This is
the single assertion about markup where the compiler is categorical after all,
and here is why: the boundary is known to it exactly (the class is right
there), and the point is not "it might not match" but who the rule belongs to.
Besides, there is a way out and it is more honest: a rule about someone else's
markup is written as a `GlobalStyle` export, where the author says outright
"this one is about someone else's". That is how the island is positioned from
the layout floor in the field project.

**Library components with a known DOM root.** Someone else's component that
renders a known element (`<Link>` from react-router → `a`) is declared in the
config with the map `renders: { Link: 'a' }`. This is a declaration of the
library's contract, not a compiler exception: the skeleton knows its own
markup by itself, and someone else's from the words of the config's author.
Such a component is transparent-with-a-tag: the className and the JSX children
at the point of use are considered delivered onto the declared element.

**Transparent subcomponents.** A component is a style boundary only if its
root carries a PascalCase class of the same name
(`<article className="Story">`). A helper component without such a class —
including one that returns a `Fragment` — is transparent: it is a way to split
a big component into parts, not a unit of styles. Its markup is pasted into
the owner's skeleton at the point of use and is styled as part of the owner;
it has no style pair of its own and no entry in `Markup`.
JSX children passed to a transparent wrapper
(`<SubWrapper><FullComponent/></SubWrapper>`) are pasted into its
`{children}` slot. Same-named elements without classes merge into a single
node when pasted — CSS would not have told them apart anyway; to style them
separately, give them classes.

**Context providers.** A provider renders no DOM: it only passes its
`children` on. So it is not a node of the skeleton: what it wraps counts as
the children of the provider's parent, wherever it stands. The compiler
recognizes the form `<Ctx.Provider>` by the dot, and the React 19 form
`<Ctx value>` by the declaration — `Ctx` is created with `createContext` in
the same file or in the project file it is imported from (a `.ts` file
counts too). A context from a package is not recognized and stays a boundary.

## States and variants

Ordinary classes: a camelCase key on the element you need (`compact`,
`urgent`, `open`, `active`). The chain component prop ↔ class in the markup ↔
key in the style is checked by a seeing tool.

The list of an element's classes is read from `className` syntactically —
literals, the object form of `cl`/`clsx`, static pieces of a template, one
level of indirection through a `const`:

```tsx
<article className={cl('Story', { urgent, archive })}>
```

Here `Story`, `urgent`, `archive` are known: they are written as bare keys,
they autocomplete, and a typo (`argive`) is red.

**A class name lives in two forms**: camelCase in the code — where the types
and autocompletion see it — and kebab-case in CSS (`sideContent` →
`.side-content`). So the kebab form is the one that must reach the DOM. The
object form of `cl` converts its keys itself, by exactly the same rule as the
compiler; a class written in the markup as a string is written kebab by the
author (`className="side-content"`). camelCase in a string literal is a linter
**error**: the rule for it will compile, but will match nothing.

**Classes the compiler does not see.** If `className` holds an expression that
cannot be reduced to literals, the compiler declares that the list of classes
of **this element** is unknown to it, and the node's class space opens up:

```tsx
<div className={cl('Island', route)}>   // route is a variable
```
```ts
export const Island = {
  search: { … },   // 🟢 no dot, no red
  news:   { … },
}
```

This is the same mechanism as the content zone, only along a different axis:
there the subtree is unknown, here it is the element's own classes. The
blindness is local: the node's children stay strict, and so do its neighbours.
The price is that on an open node tsc does not catch a typo in the *name* of a
CSS property (the list of properties is closed, so it is the linter that
catches it, and there it is an error, not a warning).

## Slots and content zones

These are different things, and they affect validation differently.

**A slot** is an element that `{children}` render into. Other people's
components, with their own boundaries and styles, are placed there: the slot's
owner has nothing to style inside, so a slot **does not weaken validation at
all** — the owner's markup is still read in full, and a key that is not in it
gets the usual yellow (not some special freedom).

**A content zone** is an element whose internal markup is unknowable in
principle (markdown, CMS HTML). It is declared in the markup:
`dangerouslySetInnerHTML` is recognized by itself, and for renderers there is
the `data-content` attribute:

```tsx
<section className="prose" data-content>
  {renderMarkdown(text)}
</section>
```

Inside a zone, selector keys are not checked against the skeleton (there is no
skeleton), but property values are checked as before. The zone is local: only
the marked element and its subtree lose strictness, not the whole component.

The grammar inside a zone is the same as everywhere: a tag is a direct child,
a class is on the current element. The author knows markdown's markup better
than we do, so the depth is written by hand — through nesting
(`blockquote: { p: {…} }`) or with a ready-made selector (`' .highlight'`).

## `$` reference modules and collections

Everything that starts with `$` is a generated reference module (`$theme`,
`$device`, …), available as an ambient global: **no imports are written in
style files**. A token is an ordinary string `'var(--theme-paper-bright)'`: it
works as a value, in a template string, in concatenation; no `.var`.
The values of every mode are in the JSDoc of the generated module (visible on
hover).

The source of the reference modules is **collections** (in Figma: a variable
collection with modes). The config declares only the modes and their
activations (`selector`, `media`, the full form `on: [{…}]` — AND inside an
entry, OR between entries); the values lie one module per mode —
`tokens/<mode>.<collection>.ts`, the exchange format with Figma. Token files
are pure data with no imports and no signatures: the converter may overwrite
them wholesale, and consistency is checked by the linter (the first mode is
the default and the canonical structure).

Mode inheritance goes **by cascade**: a mode stores and emits only the diffs
from its parent (by default the previous mode, with an explicit `inherits` for
the exceptions). A collection with `colorScheme: true` is a light-dark axis:
colours are emitted once through `light-dark()`, the modes are one-liners with
`color-scheme`, and "auto" is native behaviour rather than a mode.

Such a collection also gives the shortcuts `'@light'` and `'@dark'` — they are
not written in the config. A rule under `'@dark'` must hold both when the theme
is chosen by hand and when it follows the system, so the shortcut unfolds into
two branches of equal weight:

```css
:root.dark .X { … }
@media (prefers-color-scheme: dark) {
  :root:not(.light) .X { … }
}
```

A dark mode is any mode whose chain of `inherits` leads to `dark` (twilight
included). A hand-written `'@dark'` in `shortcuts` wins, but the linter warns
that it hides the derived one: `'@dark': '.dark'` looks right and silently loses
the system theme.

## Typing

Every export is signed:

```ts
export const Story = {
  …
} satisfies StyleOf<Markup.Story>
```

(global styles get `satisfies GlobalStyle`). The `Markup` namespace holds
markup skeletons **in this very notation** (a style without properties);
they are generated by the watcher into `esm-styles-env.ts` together with the
declarations of the `$` globals and the types. The environment file is
entirely the generator's offspring and is never edited by hand.
(Specifically `.ts`, not `.d.ts`: under `skipLibCheck` every error in a `.d.ts`
goes silently dark, and the types become `any`.)

A skeleton node describes only **itself and its direct children**: its own
classes, the boundaries of child components, its child elements. All the rest
is a common tail: any known tag (for shortcut paths) and the special keys.
There is no need to list every descendant on every node — that gave quadratic
growth of the environment file and no benefit, because shortcut paths are
handled by the linter anyway.

A node's name is a path in namespaces (`Markup.Serp.ol.li`), so the type in a
hint and in the text of an error reads like a path in the markup. The root's
tag is not in the path — the root is the component itself.

A fragment moved out into a separate module needs to name its node — and here
the same shortening works as in the styles: if there is only one such tag
under the component, the full path is not needed (`Markup.Story.h1` instead of
`Markup.Story.header.h1`). Ambiguous tags are not shortened: as in the styles,
the path will have to be made precise. If the shortenings are not enough, that
is usually a sign that the part deserves a class-name of its own — that is,
its own pair.

## Diagnostics

There is a single line: **red is where the compiler is omniscient by
construction** (that is CSS: the list of properties and the types of values
are closed, and "I do not know such a thing" really does mean "there is no
such thing"); **yellow is any assertion about markup**, because it always
sounds like "as far as I have seen it". The price of the mistake differs too:
an extra key in a style is a dead rule, not a breakage, and a nuclear sanction
for litter is out of place.

| entry | what it is | diagnostics |
|---|---|---|
| `color: 'green'` | a property | 🟢 value by csstype |
| `color: 5` | an unusable value | 🔴 |
| `colr: 'green'` | no such property | 🔴, tsc will suggest the nearest one |
| `urgent: {…}` | a class from the markup | 🟢, autocompletes |
| `outline: {…}` | a class that is a namesake of a property | 🟢, 🟡 "the canon is `'.outline'`" |
| `aside: {…}` | a tag outside the known path | 🟢 for the types, 🟡 for the linter |
| `aside: 'x'` | a tag with a primitive | 🔴 |
| `argive: {…}` | a class outside the markup, node closed | 🔴 |
| `search: {…}` | a class outside the markup, node open | 🟢 |

The rest of the yellow (from the linter): a markup class with no style; an
ambiguous shortcut path; a part of a comma key that is not in the markup; a
PascalCase key that is not in this subtree (the selector will compile but will
most likely match nothing); a boundary component without a single style; a
mismatch between the export name and the component name. Uncovered **classes**
are always counted by the linter, uncovered **elements** only under
`lint --all`: a bare tag with no style is normal, not a debt.

Separately: `_x` and `__x` are a linter **error**, not yellow. This is not an
assertion about markup but the syntax of a past version with the opposite
meaning (see "Grammar of keys"); compiling it silently means emitting the
wrong selector.

Red lives in tsc and therefore works in any editor and in CI without our
involvement. Yellow is given by `esm-styles lint`; the same linter also holds
red on tsc's behalf where a key has no exact type — on free and open nodes,
past a shortcut jump, past an explicit combinator, in global styles. There tsc
does not know the **names** of properties (it does check the values even
there), and the list of properties is closed — so there is no doubt, and it is
a build error, not a warning.

In the editor, yellow is shown by the language service plugin
(`esm-styles/plugin` under `plugins` in tsconfig): the same linter, only it
reads the editor's buffers rather than the disk, so the underline does not
wait for a save. An assertion about markup does not become any stricter for
that — it is just visible at once.

## At-rules and commas

- `'@keyframes name'` and `'@property --name'` go on the export's root (or in
  global styles). Keyframes are typed like ordinary properties;
  `initialValue` → `initial-value`, and `syntax` may be written without
  quotes — the compiler will quote it itself.
- `'@supports (…)'`, `'@container (…)'`, `'@media (…)'` and the config
  shortcuts (`'@mobile'`, `'@dark'`) go on any node and wrap its rules.
  A shortcut from the config can unfold into either an at-rule or an ancestor
  selector; `'@light'`/`'@dark'` come from the `colorScheme` collection and
  unfold into both (see "`$` reference modules and collections").
- A key with commas is a Cartesian product: `{ 'main, aside': { 'a, button': … } }`
  gives all the combinations; each part is resolved against the skeleton
  independently. It works inside components too: the types accept a comma key
  by the pattern `` `${string},${string}` `` and check the values against the
  union of allowed nodes, while the composition of the parts (typos,
  non-existent elements) is checked by the linter — in yellow.
- Values are as written: numbers do not get a magic `px`, and `content` is not
  quoted automatically. The only exception is the empty string: `content: ''`
  obviously means `content: ""` and gets wrapped in quotes. Explicitness beats
  brevity.

## Floors

The cascade is organized in floors, as in v1, but the way they are assembled
changes: a floor is not an entry file with manual imports (there are none in
v2) but a declarative group, resolved by the same resolver that finds pairs:

```js
floors: [
  { name: 'global', include: 'global.styles.ts' },  // a single module
  { name: 'layout', include: 'layout.styles.ts' },
  { name: 'components', include: 'components/**' },
  { name: 'pages', include: 'pages/**' },
]
```

- `include` without wildcards is a prefix (`'island/'` takes the whole
  subtree); with wildcards it is more precise, and that is needed when floors
  are nested inside one another: `'island/*'` is its own level only,
  `'island/desktop/**'` is the subtree.
- A floor's contents are all the exports of all the pairs in the group.
  A collision of export names within a floor is an error.
- Every floor is by default wrapped in an `@layer` of its own name; the order
  of floors is the order of the cascade. `outputPath` carries a floor off into
  a separate folder, past the main file (conditional delivery is the
  application's concern), `minify` compresses it, and `importFloors` controls
  the composition of the main CSS (by default, those floors whose copy lies
  next to it).
- The order of files within a floor does not matter: component boundaries
  forbid mutual overrides by construction.

**Where the CSS lands is the config's business; how it is hooked up is the
application's.** A floor lists its output points, and there may be several:
the same layer is put, say, minified into `public` (served by a conditional
`<link>`) and readable next to the main file (imported from the code):

```js
{ name: 'island-desktop', include: 'island/desktop/**',
  outputs: [{ path: 'public', minify: true }, {}] }
```

The main file collects those copies that lie next to it (or exactly those
listed in `importFloors`) — but it **declares the layer order for all
floors**, including the ones delivered separately. This matters: `@layer`
priority is set by the first declaration, and without it a layer coming from a
separate `<link>` will take its place in the cascade by load order rather than
where it was meant to be.

`timestamp` emits a module with a number that changes **only together with the
emitted CSS**. The application substitutes it into the `?v=` of the files it
serves itself: without this the browser holds on to the old version at the
same address, and updating the stamp on every run means busting the cache for
nothing.

Further than that we do not go: a conditional `<link>` by userAgent,
`import './x.css'` in a route, different sets for different pages — the
application decides all of it on its own. Working schemes for Vite/React
Router and Next are worth keeping in the examples rather than in the compiler.
- Positioning a child by its parent lives a floor above the child (pages after
  components) and wins by cascade, not by specificity.

## Imports in style files

The `$` reference modules need no importing — the runtime environment provides
them itself. Ordinary helpers (`rem`, fragments, constants), on the other
hand, are imported as usual, and there is a subtlety here that is worth
explaining.

Style modules **are executed by Node**: the bundler imports them in order to
get the objects. So `paths` from `tsconfig.json` do not work — only TypeScript
knows about them, Node has never heard of them and answers
`Cannot find package '@/rem.ts'`. Setting up an alias would take three places:
in tsconfig (for the red), in the application's bundler (for the code) and in
Node (for us).

The mechanism all three understand at once is **subpath imports** from
package.json:

```json
{ "imports": { "#styles/*": "./app/styles/v2/*" } }
```

```ts
import rem from '#styles/rem.ts'
```

Node resolves `#` imports itself, TypeScript reads the same map, and so do
bundlers. One declaration instead of three, and no alias support inside
esm-styles at all: the platform can already do this.

## File layout

The notation does not depend on layout. A pair is determined by the resolver
from the conventions in the config — `components/story.tsx +
styles/story.styles.ts`, `components/story/index.tsx +
styles/story/index.styles.ts`, co-location — and by the matching export name
(`Story` ↔ `export const Story` ↔ `Markup.Story`).
Multi-file components are allowed: the skeleton extractor walks the imports
anyway, in order to recognize component boundaries.
