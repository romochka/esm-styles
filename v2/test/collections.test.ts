// Тесты генератора коллекций: tokens.css и согласованность режимов.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  tokensCss,
  checkCollections,
  type LoadedCollection,
  type LoadedMode,
} from '../src/collections.ts'

const flat = (values: Record<string, string | number>) =>
  new Map(Object.entries(values))

const mode = (
  name: string,
  resolved: Record<string, string | number>,
  extra: Partial<LoadedMode> = {}
): LoadedMode => ({
  name,
  raw: {},
  rawFlat: flat({}),
  resolved: flat(resolved),
  activations: [],
  scheme: 'light',
  file: `${name}.test.ts`,
  ...extra,
})

const theme: LoadedCollection = {
  name: 'theme',
  colorScheme: true,
  modes: [
    mode('light', {
      'ink.strong': '#111',
      radius: '4px',
      paper: 'var(--neu-cream)',
    }),
    mode('dark', {
      'ink.strong': '#eee',
      radius: '4px',
      paper: 'var(--neu-coal)',
    }, {
      scheme: 'dark',
      activations: [{ selector: '[data-theme="dark"]' }],
    }),
    mode('twilight', {
      'ink.strong': '#ccf',
      radius: '4px',
      paper: 'var(--neu-coal)',
    }, {
      scheme: 'dark',
      parent: 'dark',
      rawFlat: flat({ 'ink.strong': '#ccf' }),
      activations: [{ selector: '[data-theme="twilight"]' }],
    }),
  ],
}

const device: LoadedCollection = {
  name: 'device',
  colorScheme: false,
  modes: [
    mode('mobile', { 'radius.sm': '3px', 'spacing.md': '0.75rem' }),
    mode('desktop', { 'radius.sm': '4px', 'spacing.md': '0.75rem' }, {
      activations: [{ media: '(min-width: 768px)' }],
    }),
  ],
}

test('colorScheme: цвета один раз через light-dark, режимы — однострочники', () => {
  const css = tokensCss([theme])
  assert.match(css, /--theme-ink-strong: light-dark\(#111, #eee\);/)
  assert.match(css, /color-scheme: light dark;/)
  // var(--…) — тоже цвет: токены тем ссылаются на глобальные переменные
  assert.match(
    css,
    /--theme-paper: light-dark\(var\(--neu-cream\), var\(--neu-coal\)\);/
  )
  // одинаковые значения и не-цвета — без light-dark
  assert.match(css, /--theme-radius: 4px;/)
  // dark — только color-scheme, диффов нет
  assert.match(
    css,
    /:root\[data-theme="dark"\] \{\n  color-scheme: dark;\n\}/
  )
  // twilight — color-scheme наследника + только диффы
  assert.match(
    css,
    /:root\[data-theme="twilight"\] \{\n  color-scheme: dark;\n  --theme-ink-strong: #ccf;\n\}/
  )
})

test('обычная коллекция: дефолт в :root, режимы — диффы в @media', () => {
  const css = tokensCss([device])
  assert.match(css, /:root \{\n  --device-radius-sm: 3px;\n  --device-spacing-md: 0.75rem;\n\}/)
  const media = css.slice(css.indexOf('@media (min-width: 768px)'))
  assert.match(media, /--device-radius-sm: 4px;/)
  assert.doesNotMatch(media, /--device-spacing-md/) // дифф пуст — не пишем
})

test('согласованность: токен-сирота в не-дефолтном режиме — жёлтое', () => {
  const broken: LoadedCollection = {
    ...device,
    modes: [
      device.modes[0],
      { ...device.modes[1], rawFlat: flat({ oops: '1px' }) },
    ],
  }
  const warnings = checkCollections([broken])
  assert.equal(warnings.length, 1)
  assert.match(warnings[0].message, /"oops" is missing from the canon/)
})

test('согласованность: нецветовой токен с диффом в colorScheme — жёлтое', () => {
  const odd: LoadedCollection = {
    name: 'theme',
    colorScheme: true,
    modes: [
      mode('light', { pad: '1rem' }),
      mode('dark', { pad: '2rem' }, { scheme: 'dark' }),
    ],
  }
  const warnings = checkCollections([odd])
  assert.equal(warnings.length, 1)
  assert.match(warnings[0].message, /light-dark\(\) does not apply/)
})
