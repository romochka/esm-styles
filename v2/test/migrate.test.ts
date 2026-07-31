// Тесты зрячего мигратора v1 → v2.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractComponents } from '../src/skeleton.ts'
import { migrateSource } from '../src/migrate.ts'

const component = `
const Card = () => (
  <section className="Card">
    <header>
      <h1>t</h1>
    </header>
    <div className="body">
      <em className="note">n</em>
    </div>
  </section>
)
export default Card
`

const skeletons = new Map(
  extractComponents('card.tsx', component)
    .filter((c) => c.styled)
    .map((c) => [c.name, c.root])
)

const migrate = (source: string) =>
  migrateSource(source, 'card.styles.mjs', skeletons)

test('основной сценарий: импорты, .var, __x, _x, > x, подпись', () => {
  const { output, notes } = migrate(`import $theme from '@/$theme.mjs'

export const Card = {
  gap: '1rem',
  border: \`1px solid \${$theme.ink.faint.var}\`,
  color: $theme.ink.strong.var,
  '> header': { margin: 0 },
  __body: { padding: 0 },
  em: { _note: { fontWeight: 600 } },
  ':hover': { opacity: 1 },
}
`)
  assert.equal(notes.length, 0)
  assert.doesNotMatch(output, /import \$theme/)
  assert.match(output, /\$\{\$theme\.ink\.faint\}/)
  assert.match(output, /color: \$theme\.ink\.strong,/)
  // экспорт — сам корневой узел: вершины с тегом корня в v2 нет
  assert.doesNotMatch(output, /section: \{/)
  assert.match(output, /\} satisfies StyleOf<Markup\.Card>/)
  assert.match(output, /header: \{ margin: 0 \}/)
  assert.match(output, /div: \{ '\.body': \{ padding: 0 \} \}/)
  assert.match(output, /'\.note': \{ fontWeight: 600 \}/)
  assert.match(output, /':hover': \{ opacity: 1 \}/)
})

test("цепочка '> a > b' раскладывается во вложенность", () => {
  const { output, notes } = migrate(`export const Card = {
  '> div > em': { fontStyle: 'normal' },
}
`)
  assert.equal(notes.length, 0)
  assert.match(output, /div: \{ em: \{ fontStyle: 'normal' \} \}/)
})

test("'> .x' находит носителя класса среди детей", () => {
  const { output, notes } = migrate(`export const Card = {
  '> .body': { padding: 0 },
}
`)
  assert.equal(notes.length, 0)
  assert.match(output, /div: \{ '\.body': \{ padding: 0 \} \}/)
})

test('дубликаты целей не производятся молча — второе в заметки', () => {
  const { output, notes } = migrate(`export const Card = {
  '> div > em': { fontStyle: 'normal' },
  __body: { padding: 0 },
}
`)
  assert.match(output, /div: \{ em: \{ fontStyle: 'normal' \} \}/)
  // точный путь занят — переводим в явного потомка, а не роняем в заметки:
  // молчащий стиль хуже менее точного
  assert.match(output, /' \.body': \{ padding: 0 \}/)
  assert.equal(notes.length, 1)
  assert.match(notes[0], /the key "div" is already taken/)
})

test('носитель глубже прямого ребёнка — вклейка полным путём', () => {
  const { output, notes } = migrate(`export const Card = {
  __note: { color: 'red' },
  em: { fontStyle: 'italic' },
}
`)
  assert.equal(notes.length, 0)
  assert.match(output, /div: \{ em: \{ note: \{ color: 'red' \} \} \}/)
  assert.match(output, /em: \{ fontStyle: 'italic' \}/)
})

test('носителя нет в разметке — явный потомок плюс заметка', () => {
  const { output, notes } = migrate(`export const Card = {
  __ghost: { color: 'red' },
}
`)
  assert.doesNotMatch(output, /__ghost/)
  assert.match(output, /' \.ghost': \{ color: 'red' \}/)
  assert.equal(notes.length, 1)
  assert.match(notes[0], /no carrier of the class is in the markup/)
})

test('camelCase-класс в явном потомке приводится к kebab', () => {
  const { output } = migrate(`export const Card = {
  __foldInner: { color: 'red' },
}
`)
  assert.match(output, /' \.fold-inner':/)
})

test('экспорт без компонента и фабрика — в заметки', () => {
  const { notes } = migrate(`export const rotating = (px) => ({ width: px })
export const defaults = {
  body: { margin: 0 },
}
`)
  assert.equal(notes.length, 2)
  assert.match(notes[0], /is not an object \(a factory\?\)/)
  assert.match(notes[1], /global styles or a floor/)
})
