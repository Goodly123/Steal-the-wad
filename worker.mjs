import { action, fail } from './game.mjs'

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }
const expiry = 3_600_000

async function run(db, operation, input, token, context) {
  const fresh = operation === 'create' || operation === 'practice'
  const code = String(input.code ?? '').trim()
  if (!fresh && !/^\d{6}$/.test(code)) fail('Enter a six-digit room code.', 404)

  for (let attempt = 0; attempt < 12; attempt++) {
    const row = fresh ? null : await db.prepare(
      'SELECT data, version, updated FROM rooms WHERE code = ?'
    ).bind(code).first()
    const room = row && row.updated >= Date.now() - expiry ? JSON.parse(row.data) : null
    const rooms = new Map(room ? [[code, room]] : [])
    const previous = room && JSON.stringify({ ...room, updated: 0 })
    const result = action(rooms, operation, input, token)
    const next = rooms.get(result.state.code)
    if (operation === 'state' && previous === JSON.stringify({ ...next, updated: 0 }) && Date.now() - row.updated < 60_000) return result
    const data = JSON.stringify(next)
    const write = fresh
      ? await db.prepare('INSERT OR IGNORE INTO rooms (code, updated, data) VALUES (?, ?, ?)').bind(next.code, next.updated, data).run()
      : await db.prepare('UPDATE rooms SET version = version + 1, data = ?, updated = ? WHERE code = ? AND version = ?').bind(data, next.updated, code, row.version).run()
    if (write.meta.changes) {
      if (fresh) context.waitUntil(db.prepare('DELETE FROM rooms WHERE updated < ?').bind(Date.now() - expiry).run().catch(console.error))
      return result
    }
  }
  fail('The room is busy. Try again.', 503)
}

export default {
  async fetch(request, env, context) {
    const path = new URL(request.url).pathname
    if (request.method === 'GET' && path === '/') return new Response(PAGE, { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } })
    try {
      if (request.method !== 'POST' || !path.startsWith('/api/')) fail('Not found.', 404)
      const body = await request.text()
      if (body.length > 4096) fail('Request is too large.', 413)
      let input
      try { input = JSON.parse(body) } catch { fail('Invalid request.') }
      if (!input || typeof input !== 'object') fail('Invalid request.')
      const token = request.headers.get('Authorization')?.replace(/^Bearer /, '')
      return Response.json(await run(env.DB, path.slice(5), input, token, context), { headers })
    } catch (error) {
      if (!error.status) console.error(error)
      return Response.json({ error: error.status ? error.message : 'Something went wrong.' }, { status: error.status ?? 500, headers })
    }
  }
}
