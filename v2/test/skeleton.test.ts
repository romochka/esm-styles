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

test('cl с объектной формой читается целиком — узел остаётся закрытым', () => {
  const [c] = extract(`
    const Story = ({ compact, urgent }: any) => (
      <article className={cl('Story', { compact, urgent })}>
        <p>x</p>
      </article>
    )
  `)
  assert.deepEqual(c.root.classes.sort(), ['compact', 'urgent'])
  assert.equal(c.root.openClasses, false)
})

test('невыразимое выражение в className открывает узел (и только его)', () => {
  const [c] = extract(`
    const Nav = ({ open, section }: any) => (
      <nav className={cl('Nav', { open }, section)}>
        <ul className="menu"><li>x</li></ul>
      </nav>
    )
  `)
  assert.deepEqual(c.root.classes, ['open'])
  assert.equal(c.root.openClasses, true)
  // слепота локальна: ребёнок прочитан целиком и остаётся строгим
  assert.equal(c.root.children[0].openClasses, false)
  assert.deepEqual(c.root.children[0].classes, ['menu'])
})

test('условие не считается источником классов', () => {
  const [c] = extract(`
    const Card = ({ wide }: any) => (
      <section className={wide ? 'Card big' : 'Card'}>x</section>
    )
  `)
  assert.deepEqual(c.root.classes, ['big'])
  assert.equal(c.root.openClasses, false)
})

test('шаблонная строка: статические куски читаются, узел открывается', () => {
  const [c] = extract(`
    const Island = ({ prev, name }: any) => (
      <div className={cl('Island', 'panel', \`\${prev}-to-\${name}\`)}>x</div>
    )
  `)
  assert.deepEqual(c.root.classes, ['panel'])
  assert.equal(c.root.openClasses, true)
})

test('undefined в тернарнике — пустышка, а не слепота', () => {
  const [c] = extract(`
    const Nav = ({ wrong }: any) => {
      const buttonClassName = wrong ? 'wrong' : undefined
      return (
        <nav className="Nav">
          <button className={buttonClassName}>x</button>
        </nav>
      )
    }
  `)
  const button = c.root.children[0]
  assert.deepEqual(button.classes, ['wrong'])
  assert.equal(button.openClasses, false)
})

test('корень ищется сквозь обёртки: селекторы смотрят только вниз', () => {
  const [c] = extract(`
    const Serp = () => (
      <SourcesProvider sources={s}>
        <section className="Serp">
          <ol />
        </section>
      </SourcesProvider>
    )
  `)
  assert.equal(c.styled, true)
  assert.equal(c.root.tag, 'section')
  assert.equal(c.rootTagKnown, true)
  assert.equal(c.root.children[0].tag, 'ol')
})

test('класс, отданный чужому компоненту: корень открыт, тег неизвестен', () => {
  const [c] = extract(`
    import Resizer from './resizer'
    const Island = ({ route }: any) => (
      <Resizer className={cl('Island', route)} as="nav">
        <section><div /></section>
      </Resizer>
    )
  `)
  assert.equal(c.styled, true)
  assert.equal(c.rootTagKnown, false)
  // узел открыт, но не свободен: грамматика обычная, неизвестно лишь дерево
  assert.equal(c.root.openClasses, true)
  assert.equal(c.root.free, false)
  assert.deepEqual(c.root.children, [])
})

test('тег из пропа: дерево известно, имя тега — нет', () => {
  const [c] = extract(`
    const Resizer = ({ as: Component = 'section', className }: any) => (
      <Component className={cl('Resizer', className)}>
        <div>{children}</div>
      </Component>
    )
  `)
  assert.equal(c.styled, true)
  assert.equal(c.rootTagKnown, false)
  assert.equal(c.root.free, false)
  assert.equal(c.root.children[0].tag, 'div')
})

test('два носителя класса на одном уровне — корня нет', () => {
  const [c] = extract(`
    const Card = () => (
      <div>
        <section className="Card" />
        <footer className="Card" />
      </div>
    )
  `)
  assert.equal(c.styled, false)
})

test('носитель ниже корня не мешает', () => {
  const [c] = extract(`
    const Card = () => (
      <div className="Card">
        <section className="Card" />
      </div>
    )
  `)
  assert.equal(c.styled, true)
  assert.equal(c.root.tag, 'div')
  assert.equal(c.rootTagKnown, true)
})

test('разметка, собранная в const, попадает в скелет', () => {
  const [story] = extract(
    `
      export const Story = ({ mobile }: { mobile?: boolean }) => {
        const center = mobile
          ? <button className="current">x</button>
          : <span className="current">x</span>
        const tail = <em className="tail" />
        return (
          <article className="Story">
            <div className="pager">
              {center}
              {tail}
            </div>
          </article>
        )
      }
  `)
  const pager = story.root.children[0]
  assert.deepEqual(pager.classes, ['pager'])
  assert.deepEqual(
    pager.children.map((c) => `${c.tag}.${c.classes.join('.')}`).sort(),
    ['button.current', 'em.tail', 'span.current']
  )
})

test('в вызовы и свойства за разметкой не заходим', () => {
  const [story] = extract(
    `
      const icons = { star: <i className="star" /> }
      const render = () => <b className="bold" />
      export const Story = () => (
        <article className="Story">
          <div className="box">{icons.star}{render()}</div>
        </article>
      )
  `)
  const box = story.root.children[0]
  // переменная внутри вызова или обращения к свойству значит что угодно —
  // притащить оттуда JSX означало бы соврать о разметке
  assert.deepEqual(box.children, [])
})

test('ранние возвраты — варианты одного места, а не один корень', () => {
  const [option] = extract(`
    export const Option = ({ active, href }: { active?: boolean; href?: string }) => {
      if (!active && !href) return null
      if (active) return <span className="option active">a</span>
      if (!href) return <span className="option disabled">d</span>
      return <a className="option" href={href}>l</a>
    }
  `)
  // прозрачный: класса-имени нет — все ветки вклеятся владельцу
  assert.equal(option.styled, false)
  assert.equal(option.root.tag, '#fragment')
  assert.deepEqual(
    option.root.children.map((c) => `${c.tag}.${c.classes.join('.')}`).sort(),
    ['a.option', 'span.option.active.disabled']
  )
})

test('носитель класса-имени ищется по всем ветвям', () => {
  const [box] = extract(`
    export const Box = ({ wide }: { wide?: boolean }) => {
      if (wide) return <section className="Box wide"><p>x</p></section>
      return <section className="Box"><em>y</em></section>
    }
  `)
  assert.equal(box.styled, true)
  assert.equal(box.root.tag, 'section')
  assert.deepEqual(box.root.classes, ['wide'])
  assert.deepEqual(box.root.children.map((c) => c.tag).sort(), ['em', 'p'])
})

test('голый тернарный корень в return — полиморфный корень', () => {
  const [thumb] = extract(`
    export const Thumb = ({ href }: { href?: string }) => {
      return href ? (
        <a className="Thumb" href={href}><img /></a>
      ) : (
        <button className="Thumb"><img /><span>soon</span></button>
      )
    }
  `)
  assert.equal(thumb.styled, true)
  assert.equal(thumb.rootTagKnown, false)
  assert.deepEqual(thumb.root.children.map((c) => c.tag).sort(), ['img', 'span'])
})

test('тернарник и && без фигурных скобок, корень через const', () => {
  const [a, b] = extract(`
    export const A = ({ on }: { on?: boolean }) =>
      on ? <p className="A">x</p> : <p className="A off">y</p>
    export const B = ({ on }: { on?: boolean }) => {
      const body = <section className="B"><h2 /></section>
      return on && body
    }
  `)
  assert.equal(a.styled, true)
  assert.equal(a.rootTagKnown, true)
  assert.equal(a.root.tag, 'p')
  assert.deepEqual(a.root.classes, ['off'])
  assert.equal(b.styled, true)
  assert.equal(b.root.tag, 'section')
  assert.equal(b.root.children[0].tag, 'h2')
})
