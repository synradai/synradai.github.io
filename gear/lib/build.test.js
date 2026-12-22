import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('gear build stays separate from the live app and the beta', () => {
  const gear = readFileSync(new URL('../../vite.gear.config.js', import.meta.url), 'utf8')
  const live = readFileSync(new URL('../../vite.config.js', import.meta.url), 'utf8')
  const beta = readFileSync(new URL('../../vite.beta.config.js', import.meta.url), 'utf8')
  const pkg = readFileSync(new URL('../../package.json', import.meta.url), 'utf8')
  const deploy = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8')

  assert.match(gear, /base: '\/gear\/'/)
  assert.match(gear, /dist-gear/)
  assert.doesNotMatch(live, /base: '\/gear\/'/)
  assert.doesNotMatch(beta, /base: '\/gear\/'/)
  assert.match(live, /beta\(\?:\\\/\|\\\?\|\$\)/)
  assert.match(live, /gear\(\?:\\\/\|\\\?\|\$\)/)
  assert.match(live, /'gear\/\*\*'/)
  assert.match(pkg, /build:gear/)
  assert.match(pkg, /test:gear/)
  assert.ok(deploy.indexOf('npm run build') < deploy.indexOf('npm run build:beta'))
  assert.ok(deploy.indexOf('npm run build:beta') < deploy.indexOf('npm run build:gear'))
  assert.match(deploy, /cp -a dist-beta\/\. dist\/beta\//)
  assert.match(deploy, /cp -a dist-gear\/\. dist\/gear\//)
})
