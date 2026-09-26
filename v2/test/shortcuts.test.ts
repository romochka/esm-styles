// Тесты шорткатов: строки конфига и тема, выведенная из коллекции.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveShortcuts, themeShortcuts } from '../src/shortcuts.ts'

test('строка конфига — одна ветвь: at-правило или предок', () => {
  const { shortcuts } = resolveShortcuts(
    { '@mobile': '@media (max-width: 767px)', '@dim': '.dim' },
    {}
  )
  assert.deepEqual(shortcuts, {
    '@mobile': [{ at: '@media (max-width: 767px)' }],
    '@dim': [{ ancestor: '.dim' }],
  })
})

test('colorScheme-коллекция выводит @light и @dark', () => {
  const t = themeShortcuts({
    colorScheme: true,
    modes: { light: { selector: '.light' }, dark: { selector: '.dark' } },
  })
  assert.deepEqual(t['@dark'], [
    { at: undefined, ancestor: ':root.dark' },
    { at: '@media (prefers-color-scheme: dark)', ancestor: ':root:not(.light)' },
  ])
  assert.deepEqual(t['@light'], [
    { at: undefined, ancestor: ':root.light' },
    { at: '@media (prefers-color-scheme: light)', ancestor: ':root:not(.dark)' },
  ])
})

test('схема режима наследуется: twilight от dark — тёмная', () => {
  const t = themeShortcuts({
    colorScheme: true,
    modes: {
      light: { selector: '[data-theme="light"]' },
      dark: { selector: '[data-theme="dark"]' },
      twilight: { selector: '[data-theme="twilight"]', inherits: 'dark' },
    },
  })
  assert.deepEqual(
    t['@dark'].map((b) => b.ancestor),
    [':root[data-theme="dark"]', ':root[data-theme="twilight"]', ':root:not([data-theme="light"])']
  )
  assert.equal(
    t['@light'][1].ancestor,
    ':root:not([data-theme="dark"], [data-theme="twilight"])'
  )
})

test('светлый режим без активации — ручной ветки нет, системная остаётся', () => {
  const t = themeShortcuts({
    colorScheme: true,
    modes: { light: {}, dark: { selector: '.dark' } },
  })
  assert.deepEqual(t['@light'], [
    { at: '@media (prefers-color-scheme: light)', ancestor: ':root:not(.dark)' },
  ])
  assert.deepEqual(t['@dark'][1], {
    at: '@media (prefers-color-scheme: dark)',
    ancestor: undefined,
  })
})

test('написанный руками шорткат побеждает, но заслон виден', () => {
  const { shortcuts, shadowed } = resolveShortcuts(
    { '@dark': '.dark' },
    {
      theme: {
        colorScheme: true,
        modes: { light: { selector: '.light' }, dark: { selector: '.dark' } },
      },
    }
  )
  assert.deepEqual(shortcuts['@dark'], [{ ancestor: '.dark' }])
  assert.equal(shortcuts['@light'].length, 2)
  assert.deepEqual(shadowed, [{ key: '@dark', collection: 'theme' }])
})
