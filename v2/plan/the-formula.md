# abc David

## Main formula:

`{ a: { b, c, David } } = a > b, a.c, a .David`

Keys with HTML tags (`b`) are direct descendants of the current element and will be connected with child combinator (`>`) in the resulting selector: `{ a: { b } } = 'a > b'`

Other keys (`c`) are classes of the current element and will be attached to it directly: `{ a: { c } } = 'a.c'`

PascalCase keys (`David`) are classes of indirect descendants and will be connected with descendant combinator (space): `{ a: { David } } = 'a .David'`

```
{ a: { b: { c } }, David } = a > b > .c, .David
{ a: { b: { c: { David } } } } = a > b > .c .David
```

```ts
export const Page = {
  header: {
    // .Page > header
    h1: {}, // .Page > header > h1
  },
  main: {
    // .Page > main
    ol: {}, // .Page > main > ol
    ComponentA: {}, // .Page > main .ComponentA
  },
  ComponentB: {}, // .Page .ComponentB
  footer: {}, // .Page > footer
}
```
