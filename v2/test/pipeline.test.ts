// Тесты конвейера: резолв прозрачных компонентов-тёзок по импортам.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { loadProject } from '../src/pipeline.ts'

const makeApp = (files: Record<string, string>): string => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'esm-pipeline-'))
  for (const [rel, text] of Object.entries(files)) {
    const abs = path.join(root, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, text)
  }
  return root
}

test('прозрачный дубль разрешается по импорту файла-владельца', () => {
  const root = makeApp({
    'time/client-time.tsx': `
      export const ClientTime = ({ ts }: { ts: number }) => (
        <time className="local">{ts}</time>
      )
    `,
    'time/client-time-utc.tsx': `
      export const ClientTime = ({ ts }: { ts: number }) => (
        <time className="utc">{ts}</time>
      )
    `,
    'recent.tsx': `
      import { ClientTime } from './time/client-time'
      export const Recent = () => (
        <section className="Recent">
          <ul>
            <li>
              <ClientTime ts={0} />
            </li>
          </ul>
        </section>
      )
    `,
  })
  const project = loadProject(root)
  const recent = project.styled.find((c) => c.name === 'Recent')!
  const li = recent.root.children[0].children[0]
  assert.equal(li.tag, 'li')
  // дубль вклеился по импорту, а не остался границей
  assert.deepEqual(li.components, [])
  assert.equal(li.children[0].tag, 'time')
  assert.deepEqual(li.children[0].classes, ['local'])
  fs.rmSync(root, { recursive: true, force: true })
})

test('алиасный импорт (tsconfig paths) тоже указывает на дубль', () => {
  const root = makeApp({
    'tsconfig.json': `{
      // как в React Router / Vite
      "compilerOptions": { "paths": { "~/*": ["./app/*"] } }
    }`,
    'app/time/client-time.tsx': `
      export const ClientTime = () => <time className="local" />
    `,
    'app/time/client-time-utc.tsx': `
      export const ClientTime = () => <time className="utc" />
    `,
    'app/recent.tsx': `
      import ClientTime from '~/time/client-time'
      export const Recent = () => (
        <section className="Recent">
          <ClientTime />
        </section>
      )
    `,
  })
  const project = loadProject(root)
  const recent = project.styled.find((c) => c.name === 'Recent')!
  assert.deepEqual(recent.root.components, [])
  assert.deepEqual(recent.root.children[0].classes, ['local'])
  fs.rmSync(root, { recursive: true, force: true })
})

test('дубль без указующего импорта остаётся границей', () => {
  const warnings: string[] = []
  const origWarn = console.warn
  console.warn = (msg: string) => warnings.push(String(msg))
  try {
    const root = makeApp({
      'a.tsx': `export const Dup = () => <em className="a">x</em>`,
      'b.tsx': `export const Dup = () => <em className="b">x</em>`,
      'owner.tsx': `
        export const Owner = () => (
          <div className="Owner">
            <Dup />
          </div>
        )
      `,
    })
    const project = loadProject(root)
    const owner = project.styled.find((c) => c.name === 'Owner')!
    assert.deepEqual(
      owner.root.components.map((u) => u.name),
      ['Dup']
    )
    assert.ok(warnings.some((w) => w.includes('Dup')))
    fs.rmSync(root, { recursive: true, force: true })
  } finally {
    console.warn = origWarn
  }
})

test('класс, отданный обёртке из проекта: её дерево становится нашим', () => {
  const root = makeApp({
    'components/resizer.tsx': `
      const Resizer = ({ as: Component = 'section', children, className }: any) => (
        <Component className={cl('Resizer', className)}>
          <div>{children}</div>
        </Component>
      )
      export default Resizer
    `,
    'island.tsx': `
      import Resizer from './components/resizer'
      export default function Island() {
        const className = cl('Island', route, { 'is-navigating': busy })
        return (
          <Resizer className={className} as="nav">
            <section>
              <div className="tools" />
            </section>
          </Resizer>
        )
      }
    `,
  })
  const project = loadProject(root)
  const island = project.styled.find((c) => c.name === 'Island')!
  // путь от .Island до нашей разметки — это дерево обёртки, и оно известно
  const div = island.root.children[0]
  assert.equal(div.tag, 'div')
  const section = div.children[0]
  assert.equal(section.tag, 'section')
  assert.deepEqual(section.children[0].classes, ['tools'])
  // тег корня принадлежит обёртке (и приходит пропом) — в селектор не идёт
  assert.equal(island.rootTagKnown, false)
  // класс обёртки живёт в её собственной паре
  assert.deepEqual(island.root.classes, [])
  // список классов корня неизвестен: cl('Island', route, …)
  assert.equal(island.root.openClasses, true)
  fs.rmSync(root, { recursive: true, force: true })
})

test('обёртка не из проекта — слепота остаётся', () => {
  const root = makeApp({
    'island.tsx': `
      import { Dialog } from 'some-ui-kit'
      export default function Island() {
        return (
          <Dialog className="Island">
            <section><div className="tools" /></section>
          </Dialog>
        )
      }
    `,
  })
  const project = loadProject(root)
  const island = project.styled.find((c) => c.name === 'Island')!
  assert.deepEqual(island.root.children, [])
  assert.equal(island.root.unknownTree, true)
  fs.rmSync(root, { recursive: true, force: true })
})

test('renders в полиморфном корне: ветка <Link> не теряется', () => {
  const root = makeApp({
    'thumb.tsx': `
      import { Link } from 'react-router'
      export const Thumb = ({ href }: { href?: string }) =>
        href ? (
          <Link className="Thumb link-like" to={href}><img /><em /></Link>
        ) : (
          <button className="Thumb"><img /></button>
        )
    `,
  })
  const [thumb] = loadProject(root, { Link: 'a' }).styled
  // теги веток разные — в селектор идёт только .Thumb
  assert.equal(thumb.rootTagKnown, false)
  assert.deepEqual(thumb.root.children.map((c) => c.tag).sort(), ['em', 'img'])
  assert.deepEqual(thumb.root.classes, ['linkLike'])
})

test('renders в корне-единственной ветке: тег известен', () => {
  const root = makeApp({
    'nav.tsx': `
      import { Link } from 'react-router'
      export const Nav = () => <Link className="Nav" to="/"><span /></Link>
    `,
  })
  const [nav] = loadProject(root, { Link: 'a' }).styled
  assert.equal(nav.rootTagKnown, true)
  assert.equal(nav.root.tag, 'a')
  assert.equal(nav.root.unknownTree, undefined)
  assert.deepEqual(nav.root.children.map((c) => c.tag), ['span'])
})

test('ветка-компонент без renders: тег корня уже не утверждаем', () => {
  const root = makeApp({
    'thumb.tsx': `
      import { Link } from 'react-router'
      export const Thumb = ({ href }: { href?: string }) =>
        href ? <Link className="Thumb" to={href} /> : <button className="Thumb" />
    `,
  })
  const [thumb] = loadProject(root).styled
  assert.equal(thumb.rootTagKnown, false)
})

test('две ветки-компонента из renders — корень собирается из обеих', () => {
  const root = makeApp({
    'item.tsx': `
      import { Link, NavLink } from 'react-router'
      export const Item = ({ nav }: { nav?: boolean }) =>
        nav ? <NavLink className="Item" to="/"><b /></NavLink>
            : <Link className="Item" to="/"><i /></Link>
    `,
  })
  const [item] = loadProject(root, { Link: 'a', NavLink: 'a' }).styled
  assert.equal(item.rootTagKnown, true)
  assert.equal(item.root.tag, 'a')
  assert.deepEqual(item.root.children.map((c) => c.tag).sort(), ['b', 'i'])
})

// Провайдер контекста DOM не рисует — только передаёт children. Узлом
// скелета он быть не должен: иначе разрывает дерево между родителем
// и детьми, и `main > .X` превращается в потомка.

test('провайдер контекста (React 19, из .ts) прозрачен: дети — дети родителя', () => {
  const root = makeApp({
    'lib/open-story.ts': `
      import { createContext } from 'react'
      export const OpenStoryContext = createContext<(() => void) | null>(null)
    `,
    'issue.tsx': `export const Issue = () => <section className="Issue" />`,
    'digest.tsx': `export const Digest = () => <section className="Digest" />`,
    'home.tsx': `
      import { OpenStoryContext } from './lib/open-story'
      import { Issue } from './issue'
      import { Digest } from './digest'
      export const Home = ({ open, digest }: any) => (
        <div className="Home">
          <main>
            <OpenStoryContext value={open}>
              {digest ? <Digest /> : <Issue />}
            </OpenStoryContext>
            <footer />
          </main>
        </div>
      )
    `,
  })
  const project = loadProject(root)
  const home = project.styled.find((c) => c.name === 'Home')!
  const main = home.root.children[0]
  assert.equal(main.tag, 'main')
  assert.deepEqual(
    main.components.map((u) => u.name).sort(),
    ['Digest', 'Issue']
  )
  assert.deepEqual(main.children.map((c) => c.tag), ['footer'])
  fs.rmSync(root, { recursive: true, force: true })
})

test('провайдер, объявленный в том же файле, тоже прозрачен; тег под ним — ребёнок', () => {
  const root = makeApp({
    'page.tsx': `
      import React from 'react'
      const Ctx = React.createContext(0)
      export const Page = () => (
        <div className="Page">
          <Ctx value={1}>
            <section><h1 /></section>
          </Ctx>
        </div>
      )
    `,
  })
  const page = loadProject(root).styled.find((c) => c.name === 'Page')!
  assert.deepEqual(page.root.components, [])
  assert.equal(page.root.children[0].tag, 'section')
  assert.equal(page.root.children[0].children[0].tag, 'h1')
  fs.rmSync(root, { recursive: true, force: true })
})

test('обёртка-провайдер с {children} пропускает разметку насквозь', () => {
  const root = makeApp({
    'store.tsx': `
      import { createContext } from 'react'
      export const StoreContext = createContext(null)
      export const StoreProvider = ({ children }: any) => (
        <StoreContext value={null}>{children}</StoreContext>
      )
    `,
    'sources.tsx': `
      import { createContext } from 'react'
      export const SourcesContext = createContext(new Map())
      export const SourcesProvider = ({ children }: any) => (
        <SourcesContext.Provider value={new Map()}>{children}</SourcesContext.Provider>
      )
    `,
    'list.tsx': `
      import { StoreProvider } from './store'
      import { SourcesProvider } from './sources'
      export const List = () => (
        <section className="List">
          <StoreProvider><ul /></StoreProvider>
          <SourcesProvider><ol /></SourcesProvider>
        </section>
      )
    `,
  })
  const list = loadProject(root).styled.find((c) => c.name === 'List')!
  assert.deepEqual(list.root.components, [])
  assert.deepEqual(list.root.children.map((c) => c.tag).sort(), ['ol', 'ul'])
  fs.rmSync(root, { recursive: true, force: true })
})

test('чужой компонент, не контекст, остаётся границей', () => {
  const root = makeApp({
    'lib/helpers.ts': `export const notContext = 1`,
    'card.tsx': `
      import { Tooltip } from 'some-lib'
      import { notContext } from './lib/helpers'
      export const Card = () => (
        <div className="Card">
          <Tooltip><span /></Tooltip>
        </div>
      )
    `,
  })
  const card = loadProject(root).styled.find((c) => c.name === 'Card')!
  assert.deepEqual(card.root.components.map((u) => u.name), ['Tooltip'])
  assert.deepEqual(card.root.children, [])
  fs.rmSync(root, { recursive: true, force: true })
})
