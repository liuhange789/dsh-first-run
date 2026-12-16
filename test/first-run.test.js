import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { apply, name, inject } from '../src/index.js'
import { parseNodeVersion, runStep } from '../src/core/steps.js'
import { FIRST_PLUGINS } from '../src/core/catalog.js'

const PROVIDER_KEYS = ['DSH_API_KEY', 'DEEPSEEK_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'DASHSCOPE_API_KEY', 'MOONSHOT_API_KEY', 'GEMINI_API_KEY']

function mockCtx() {
  const commands = new Map()
  const tools = new Map()
  return {
    commands,
    tools,
    log() {},
    commandsApi: {
      register(definition) {
        commands.set(definition.name, definition)
        return () => commands.delete(definition.name)
      },
    },
    toolsApi: {
      register(definition) {
        tools.set(definition.name, definition)
        return () => tools.delete(definition.name)
      },
    },
  }
}

async function makeHome(withProfile = true) {
  const home = await mkdtemp(path.join(os.tmpdir(), 'dsh-first-run-'))
  if (withProfile) {
    const profile = path.join(home, 'profiles', 'web')
    await mkdir(path.join(profile, 'node_modules'), { recursive: true })
    await writeFile(path.join(profile, 'package.json'), JSON.stringify({ name: 'dsh-profile-web', dependencies: {} }))
  }
  return home
}

function withEnv(home, extra = {}) {
  const saved = {}
  for (const key of ['DSH_HOME', ...PROVIDER_KEYS]) saved[key] = process.env[key]
  process.env.DSH_HOME = home
  for (const key of PROVIDER_KEYS) delete process.env[key]
  Object.assign(process.env, extra)
  return () => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

test('plugin exposes the DSH contract', () => {
  assert.equal(name, '@liuhange/dsh-first-run')
  assert.deepEqual([...inject], ['tools', 'commands'])
  assert.equal(FIRST_PLUGINS.length, 6)
  assert.ok(FIRST_PLUGINS.every((plugin) => plugin.name && plugin.version && plugin.why))
})

test('node version parsing accepts v-prefixed and bare versions', () => {
  assert.deepEqual(parseNodeVersion('v20.11.1'), { major: 20, minor: 11, patch: 1 })
  assert.deepEqual(parseNodeVersion('24.13.0'), { major: 24, minor: 13, patch: 0 })
  assert.equal(parseNodeVersion('not-a-version'), null)
})

test('a missing profile and missing provider are reported, not guessed', async () => {
  const home = await makeHome(false)
  const restore = withEnv(home)
  try {
    const profile = await runStep('profile', { env: process.env })
    assert.equal(profile.status, 'todo')
    assert.ok(profile.evidence[0].includes('profiles'))
    const provider = await runStep('provider', { env: process.env })
    assert.equal(provider.status, 'todo')
    assert.ok(provider.next.includes('onboard_check'))
  } finally {
    restore()
    await rm(home, { recursive: true, force: true })
  }
})

test('a provider key in the environment counts as configured, and is masked', async () => {
  const home = await makeHome()
  const restore = withEnv(home, { DEEPSEEK_API_KEY: 'sk-abcdefghijklmnop' })
  try {
    const provider = await runStep('provider', { env: process.env })
    assert.equal(provider.status, 'done')
    assert.ok(provider.evidence.some((item) => item.includes('DEEPSEEK_API_KEY')))
    assert.ok(!provider.evidence.join(' ').includes('sk-abcdefghijklmnop'), 'key must never be printed in full')
  } finally {
    restore()
    await rm(home, { recursive: true, force: true })
  }
})

test('six-step flow: status → checks → demo writes a real file → unlock', async () => {
  const home = await makeHome()
  const workspace = await mkdtemp(path.join(os.tmpdir(), 'dsh-first-run-ws-'))
  const restore = withEnv(home, { DEEPSEEK_API_KEY: 'sk-test-000000000000' })
  try {
    const state = mockCtx()
    const ctx = { ...state, commands: state.commandsApi, tools: state.toolsApi }
    const dispose = apply(ctx, { locale: 'en', workspace })
    assert.ok(state.tools.has('onboard_status'))
    assert.ok(state.commands.has('onboard'))

    const start = await state.tools.get('onboard_status').execute({}, {})
    assert.match(start, /0\/6/)
    assert.match(start, /runtime/)

    const locked = await state.tools.get('onboard_unlock').execute({}, {})
    assert.match(locked, /Not unlocked yet/)

    const early = await state.tools.get('onboard_unlock').execute({ force: true }, {})
    assert.match(early, /dsh-doctor/)
    assert.match(early, /dsh plugin --profile web add/)

    const workspaceVerdict = await state.tools.get('onboard_check').execute({ step: 'workspace' }, {})
    assert.match(workspaceVerdict, /accepts writes/)

    const demo = await state.tools.get('onboard_demo').execute({}, {})
    assert.match(demo, /Wrote/)
    const written = await readFile(path.join(workspace, '.dsh-first-run', 'hello.md'), 'utf8')
    assert.match(written, /DSH first run/)

    await state.tools.get('onboard_check').execute({ step: 'profile' }, {})
    await state.tools.get('onboard_check').execute({ step: 'provider' }, {})
    await state.tools.get('onboard_check').execute({ step: 'runtime' }, {})

    const after = await state.tools.get('onboard_status').execute({}, {})
    assert.match(after, /\[x\] demo/)

    const unlocked = await state.tools.get('onboard_unlock').execute({}, {})
    assert.match(unlocked, /Six plugins worth installing first/)
    assert.match(unlocked, /dsh-run-story/)

    const bad = await state.commands.get('onboard').handler({ rawInput: 'nope' })
    assert.equal(bad.kind, 'error')
    assert.match(bad.text, /Unknown step/)

    const reset = await state.commands.get('onboard').handler({ rawInput: 'reset' })
    assert.equal(reset.kind, 'success')
    assert.match(reset.text, /reset/i)
    const cleared = await state.tools.get('onboard_status').execute({}, {})
    assert.match(cleared, /0\/6/)

    dispose()
    assert.equal(state.tools.size, 0)
  } finally {
    restore()
    await rm(home, { recursive: true, force: true })
    await rm(workspace, { recursive: true, force: true })
  }
})
