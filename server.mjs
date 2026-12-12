import http from 'node:http'
import { action, fail } from './game.mjs'
import { readFileSync } from 'node:fs'

const page = readFileSync(new URL('./index.html', import.meta.url))
const rooms = new Map()
async function readBody(req) {
  let body = ''
  for await (const chunk of req) {
    body += chunk
    if (body.length > 4096) fail('Request is too large.', 413)
  }
  try {
    const data = JSON.parse(body)
    if (!data || typeof data !== 'object') fail('Invalid request.')
    return data
  } catch {
    fail('Invalid request.')
  }
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  const pathname = new URL(req.url, 'http://localhost').pathname
  if (req.method === 'GET' && pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    return res.end(page)
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  try {
    if (req.method !== 'POST' || !pathname.startsWith('/api/')) fail('Not found.', 404)
    const result = action(rooms, pathname.slice(5), await readBody(req), req.headers.authorization?.replace(/^Bearer /, ''))
    res.end(JSON.stringify(result))
  } catch (error) {
    res.statusCode = error.status ?? 500
    if (!error.status) console.error(error)
    res.end(JSON.stringify({ error: error.status ? error.message : 'Something went wrong.' }))
  }
})

setInterval(() => {
  for (const [code, room] of rooms) {
    if (Date.now() - room.updated > 3_600_000) rooms.delete(code)
  }
}, 60_000).unref()

server.listen(Number(process.env.PORT ?? 3000), '0.0.0.0', () => {
  console.log('Steal the Wad listening on port', server.address().port)
})
