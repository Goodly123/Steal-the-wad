import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const output = new URL('./dist/server/', import.meta.url)
mkdirSync(output, { recursive: true })
const game = read('./game.mjs').replace(/^export /gm, '')
const worker = read('./worker.mjs').replace(/^import .*\n/, '')
writeFileSync(new URL('index.js', output), 'const PAGE = ' + JSON.stringify(read('./index.html')) + '\n' + game + worker)
