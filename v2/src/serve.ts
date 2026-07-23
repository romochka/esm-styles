// esm-styles v2 — крошечный статический сервер для демо dream.
// Маршруты Next-стиля мапятся на статические html.
// Запуск: node v2/src/serve.ts (порт 4321)

import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { v2Root } from './config.ts'

const dream = path.join(v2Root, 'dream')
const port = 4321

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
}

const resolve = (url: string): string | undefined => {
  if (url === '/' || url === '/about') return path.join(dream, 'demo/index.html')
  if (url === '/archive') return path.join(dream, 'demo/archive.html')
  if (url.startsWith('/story')) return path.join(dream, 'demo/story.html')
  if (url.startsWith('/css/')) return path.join(dream, url.slice(1))
  if (url.startsWith('/img/')) return path.join(dream, 'demo', url.slice(1))
  return undefined
}

http
  .createServer((req, res) => {
    const file = resolve((req.url ?? '/').split('?')[0])
    if (!file || !fs.existsSync(file)) {
      res.writeHead(404).end('not found')
      return
    }
    res.writeHead(200, {
      'content-type': types[path.extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    })
    res.end(fs.readFileSync(file))
  })
  .listen(port, () => console.log(`dream: http://localhost:${port}`))
