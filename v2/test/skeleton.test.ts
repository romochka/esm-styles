// Тесты экстрактора скелетов (node:test, нативный TS).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractComponents } from '../src/skeleton.ts'

const extract = (source: string) => extractComponents('test.tsx', source)

test('корень, классы, дети, kebab→camel', () => {
  const [c] = extract(`
    const Card = ({ on }: { on?: boolean }) => (
      <article className={on ? 'Card side-note on' : 'Card side-note'}>
        <header>
          <h1>t</h1>
        </header>
      </article>
    )
    export default Card
  `)
  assert.equal(c.name, 'Card')
  assert.equal(c.styled, true)
  assert.equal(c.root.tag, 'article')
  assert.deepEqual(c.root.classes.sort(), ['on', 'sideNote'])
  assert.equal(c.root.children[0].tag, 'header')
  assert.equal(c.root.children[0].children[0].tag, 'h1')
})

test('className через переменную разрешается по ссылке', () => {
  const [c] = extract(`
    const Chip = ({ hot }: { hot?: boolean }) => {
      const className = ['Chip', hot && 'hot'].filter(Boolean).join(' ')
      return <span className={className} />
    }
  `)
  assert.equal(c.styled, true)
  assert.deepEqual(c.root.classes, ['hot'])
})

test('компонент без своего класса — прозрачный; Fragment-корень тоже', () => {
  const skeletons = extract(`
    const Bare = () => <div>x</div>
    const Frag = () => (
      <>
        <header />
        <footer />
      </>
    )
  `)
  const bare = skeletons.find((s) => s.name === 'Bare')!
  const frag = skeletons.find((s) => s.name === 'Frag')!
  assert.equal(bare.styled, false)
  assert.equal(frag.styled, false)
  assert.equal(frag.root.tag, '#fragment')
  assert.deepEqual(
    frag.root.children.map((c) => c.tag),
    ['header', 'footer']
  )
})

test('границы компонентов и дети места использования', () => {
  const [c] = extract(`
    const Page = () => (
      <main className="Page">
        <Wrapper>
          <Inner />
        </Wrapper>
      </main>
    )
  `)
  const usage = c.root.components[0]
  assert.equal(usage.name, 'Wrapper')
  assert.equal(usage.slot?.components[0].name, 'Inner')
})

test('className места использования собирается (для карты renders)', () => {
  const [c] = extract(`
    const Nav = () => (
      <nav className="Nav">
        <Link className={active ? 'item active' : 'item'}>x</Link>
      </nav>
    )
  `)
  const usage = c.root.components[0]
  assert.equal(usage.name, 'Link')
  assert.deepEqual(usage.classes?.sort(), ['active', 'item'])
})

test('слот {children} помечается, но не даёт свободного режима', () => {
  const [c] = extract(`
    const Box = ({ children }: any) => (
      <div className="Box">
        <section>{children}</section>
      </div>
    )
  `)
  const section = c.root.children[0]
  assert.equal(section.slot, true)
  assert.equal(section.free, false)
})

test('зоны контента: data-content и dangerouslySetInnerHTML', () => {
  const [c] = extract(`
    const Doc = ({ html }: any) => (
      <article className="Doc">
        <section className="prose" data-content>{html}</section>
        <aside dangerouslySetInnerHTML={{ __html: html }} />
      </article>
    )
  `)
  assert.equal(c.root.children[0].free, true)
  assert.equal(c.root.children[1].free, true)
})

test('элементы внутри map/условий попадают в скелет, одноимённые сливаются', () => {
  const [c] = extract(`
    const List = ({ items }: any) => (
      <ul className="List">
        {items.map((i: any) => (
          <li key={i}>
            <a href={i}>x</a>
          </li>
        ))}
        {items.length === 0 && <li className="empty" />}
      </ul>
    )
  `)
  assert.equal(c.root.children.length, 1)
  const li = c.root.children[0]
  assert.deepEqual(li.classes, ['empty'])
  assert.equal(li.children[0].tag, 'a')
})
