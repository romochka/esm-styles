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
