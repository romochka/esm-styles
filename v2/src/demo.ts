// esm-styles v2 — статический рендер dream-приложения.
// Без фреймворка: esbuild собирает TSX, renderToStaticMarkup рендерит
// страницы, сверху — демо-панель переключения тем и скрипт бургера.
// Картинки: по всем src="/img/…" генерируются SVG-заглушки
// с детерминированным цветом из имени файла.
// Запуск: npm run demo:v2 (перед этим npm run css:v2)

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import esbuild from 'esbuild'
import { v2Root } from './config.ts'

const demoDir = path.join(v2Root, 'dream', 'demo')
const bundleFile = path.join(demoDir, '.bundle.mjs')

fs.mkdirSync(demoDir, { recursive: true })

await esbuild.build({
  entryPoints: [path.join(v2Root, 'src', 'demo-entry.tsx')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  packages: 'external', // react и node-builtins — нативным импортом
  jsx: 'automatic',
  outfile: bundleFile,
  logLevel: 'silent',
})

const { pages } = (await import(
  `${pathToFileURL(bundleFile).href}?v=${fs.statSync(bundleFile).mtimeMs}`
)) as {
  pages: Record<string, { title: string; html: () => string }>
}

// --- демо-обвязка (не esm-styles: панель тем и бургер — хром демо) -----------

const demoChrome = `
<div class="demo-panel">
  <button data-theme="auto">auto</button>
  <button data-theme="light">light</button>
  <button data-theme="dark">dark</button>
  <button data-theme="twilight">twilight</button>
</div>
<script>
  for (const button of document.querySelectorAll('.demo-panel button')) {
    button.onclick = () => {
      const theme = button.dataset.theme
      if (theme === 'auto') delete document.documentElement.dataset.theme
      else document.documentElement.dataset.theme = theme
    }
  }
  const nav = document.querySelector('nav.Nav')
  nav?.querySelector('button')?.addEventListener('click', () => {
    nav.classList.toggle('open')
  })
</script>`

const demoStyle = `
<style>
  .demo-panel { position: fixed; right: 1rem; bottom: 1rem; display: flex;
    gap: 0.3rem; padding: 0.4rem; border: 1px solid var(--theme-ink-faint);
    border-radius: 8px; background: var(--theme-paper-tinted);
    font: 12px system-ui; z-index: 9; }
  .demo-panel button { border: none; background: none; cursor: pointer;
    color: var(--theme-ink-strong); padding: 0.3rem 0.5rem; border-radius: 5px; }
  .demo-panel button:hover { background: var(--theme-paper-bright); }
</style>`

const shell = (title: string, body: string): string =>
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="/css/styles.css">${demoStyle}
</head>
${body.replace('</body>', `${demoChrome}\n</body>`)}
</html>
`

// --- страницы + сбор картинок -------------------------------------------------

const imageSrcs = new Set<string>()
for (const [file, page] of Object.entries(pages)) {
  const html = shell(page.title, page.html())
  for (const m of html.matchAll(/src="(\/img\/[^"]+)"/g)) imageSrcs.add(m[1])
  fs.writeFileSync(path.join(demoDir, file), html)
}

// --- SVG-заглушки ---------------------------------------------------------------

const placeholder = (name: string): string => {
  const hue =
    [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 360
  const avatar = name.includes('authors')
  const [w, h] = avatar ? [128, 128] : [800, 450]
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">` +
    `<rect width="100%" height="100%" fill="hsl(${hue} 35% 72%)"/>` +
    `<circle cx="70%" cy="30%" r="${avatar ? 40 : 90}" fill="hsl(${hue} 45% 85%)"/>` +
    `<circle cx="25%" cy="80%" r="${avatar ? 55 : 130}" fill="hsl(${hue} 30% 60%)"/>` +
    `</svg>`
  )
}

for (const src of imageSrcs) {
  const file = path.join(demoDir, src.slice(1))
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, placeholder(path.basename(src, '.svg')))
}

console.log(
  `demo: ${Object.keys(pages).join(', ')}; placeholders: ${imageSrcs.size}`
)
