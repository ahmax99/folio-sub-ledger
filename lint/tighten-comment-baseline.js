import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const BASELINE = resolve(import.meta.dirname, 'comment-baseline.json')
const VP = resolve(import.meta.dirname, '../node_modules/.bin/vp')

const previous = readFileSync(BASELINE, 'utf8')
const allowed = JSON.parse(previous)
const total = (counts) =>
  Object.values(counts).reduce((sum, count) => sum + count, 0)

const countWithEmptyBaseline = () => {
  writeFileSync(BASELINE, '{}\n')
  const { stdout } = spawnSync(VP, ['lint', '-f', 'json'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024
  })

  return JSON.parse(stdout.slice(stdout.indexOf('{')))
    .diagnostics.filter(({ code }) => code === 'folio(no-new-comments)')
    .map(({ filename, message }) => [filename, Number.parseInt(message, 10)])
}

let next = previous
try {
  const counted = countWithEmptyBaseline()
  const tightened = Object.fromEntries(
    counted
      .map(([file, count]) => [file, Math.min(count, allowed[file] ?? 0)])
      .filter(([, count]) => count > 0)
      .toSorted(([a], [b]) => (a < b ? -1 : 1))
  )
  next = `${JSON.stringify(tightened, null, 2)}\n`
  console.log(`Comments allowed: ${total(allowed)} -> ${total(tightened)}`)
} finally {
  writeFileSync(BASELINE, next)
}
