import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { readJson, statSafe } from '../kit/fsx.js'
import { dshHome, profileDir } from '../kit/paths.js'
import { readProfile, detectDshVersion } from '../kit/profile.js'

/** The six steps, in the order a new user should do them. */
export const STEPS = ['runtime', 'profile', 'provider', 'workspace', 'demo', 'unlock']

export const STEP_TITLES = {
  runtime: 'Node and dsh are new enough',
  profile: 'A profile exists to install plugins into',
  provider: 'A model provider is configured',
  workspace: 'The workspace accepts a write',
  demo: 'One safe demo actually writes a file',
  unlock: 'Six first plugins unlocked',
}

const PROVIDER_ENV_KEYS = [
  'DSH_API_KEY',
  'DEEPSEEK_API_KEY',
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'DASHSCOPE_API_KEY',
  'MOONSHOT_API_KEY',
  'GEMINI_API_KEY',
]

const PROVIDER_CONFIG_FILES = ['config.json', 'dsh.config.json', 'providers.json', 'settings.json']

/** Parse `v20.11.1` / `24.13.0` into a comparable tuple, or null. */
export function parseNodeVersion(text) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(text ?? '').trim())
  if (!match) return null
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) }
}

function maskKey(value) {
  const text = String(value ?? '')
  if (text.length <= 8) return '*'.repeat(text.length)
  return `${text.slice(0, 4)}…${text.slice(-4)}`
}

/** Provider detection: env keys first, then any provider-shaped config file. */
export async function detectProvider(profile, env = process.env) {
  const evidence = []
  for (const key of PROVIDER_ENV_KEYS) {
    const value = env[key]
    if (value && String(value).trim()) evidence.push(`env ${key}=${maskKey(value)}`)
  }
  for (const name of PROVIDER_CONFIG_FILES) {
    const file = path.join(profile.dir, name)
    if (!(await statSafe(file))) continue
    const config = await readJson(file, null)
    if (!config) {
      evidence.push(`${name} exists but does not parse as JSON`)
      continue
    }
    const providers = config.providers ?? config.models ?? config.provider
    if (providers) evidence.push(`${name} declares ${describeProviders(providers)}`)
  }
  const homeConfig = path.join(dshHome(env), 'config.json')
  if (await statSafe(homeConfig)) {
    const config = await readJson(homeConfig, null)
    const providers = config?.providers ?? config?.models
    if (providers) evidence.push(`~/.dsh/config.json declares ${describeProviders(providers)}`)
  }
  return { configured: evidence.length > 0, evidence }
}

function describeProviders(value) {
  if (Array.isArray(value)) return `${value.length} provider(s)`
  if (typeof value === 'string') return `provider "${value}"`
  if (value && typeof value === 'object') {
    const keys = Object.keys(value)
    return keys.length ? keys.slice(0, 4).join(', ') : 'an empty provider block'
  }
  return 'a provider block'
}

/** Write a probe file and remove it, proving the directory is writable. */
export async function checkWorkspaceWritable(dir) {
  const probe = path.join(dir, `.dsh-first-run-probe-${process.pid}.txt`)
  try {
    await mkdir(dir, { recursive: true })
    await writeFile(probe, 'probe\n', 'utf8')
    await readFile(probe, 'utf8')
    await rm(probe, { force: true })
    return { ok: true, evidence: `wrote and removed ${probe}` }
  } catch (error) {
    return { ok: false, evidence: `${probe}: ${error instanceof Error ? error.message : String(error)}` }
  }
}

/**
 * One step's verdict. Every step returns the same shape so the renderer and the
 * state file stay simple: {id, status, detail, evidence[], next}.
 * status: done | todo | warn
 */
export async function runStep(id, options = {}) {
  const env = options.env ?? process.env
  const profileName = options.profile ?? 'web'
  const workspace = options.workspace ?? process.cwd()
  const profile = await readProfile(profileName, env)
  const node = parseNodeVersion(process.version)

  if (id === 'runtime') {
    const dsh = await detectDshVersion(env)
    const nodeOk = Boolean(node && (node.major > 20 || (node.major === 20 && node.minor >= 0)))
    const dshOk = Boolean(dsh)
    const evidence = [`node ${process.version}${nodeOk ? '' : ' (needs >=20)'}`, `dsh ${dsh ?? 'not found'}`]
    if (nodeOk && dshOk) return { id, status: 'done', detail: `node ${process.version}, dsh ${dsh}`, evidence, next: null }
    return {
      id,
      status: nodeOk ? 'warn' : 'todo',
      detail: nodeOk ? 'dsh was not found from this process' : 'Node is older than 20',
      evidence,
      next: nodeOk ? 'Run `dsh --version` in the same shell you start DSH from.' : 'Install Node 20 or newer, then reopen the terminal.',
    }
  }

  if (id === 'profile') {
    if (profile.exists) {
      return { id, status: 'done', detail: `profile "${profileName}" at ${profile.dir}`, evidence: [`${profile.dir}/package.json`], next: null }
    }
    return {
      id,
      status: 'todo',
      detail: `no profile "${profileName}" under ${dshHome(env)}`,
      evidence: [`missing ${profile.dir}`],
      next: `dsh plugin --profile ${profileName} list`,
    }
  }

  if (id === 'provider') {
    const provider = await detectProvider(profile, env)
    if (provider.configured) {
      return { id, status: 'done', detail: 'a provider is configured', evidence: provider.evidence, next: null }
    }
    return {
      id,
      status: 'todo',
      detail: 'no provider key or provider config found',
      evidence: [`checked: ${PROVIDER_ENV_KEYS.join(', ')}`, `checked: ${PROVIDER_CONFIG_FILES.map((f) => `${profile.dir}/${f}`).join(', ')}`],
      next: 'Set one provider key in the environment DSH runs in, then re-run onboard_check("provider"). The demo works without a key.',
    }
  }

  if (id === 'workspace') {
    const probe = await checkWorkspaceWritable(workspace)
    return probe.ok
      ? { id, status: 'done', detail: `${workspace} accepts writes`, evidence: [probe.evidence], next: null }
      : { id, status: 'todo', detail: `${workspace} is not writable`, evidence: [probe.evidence], next: 'Open DSH in a folder you own, then re-run onboard_check("workspace").' }
  }

  if (id === 'demo') {
    const demo = await writeDemo(workspace)
    return demo.ok
      ? { id, status: 'done', detail: `wrote ${demo.file}`, evidence: [`${demo.bytes} bytes`, `first line: ${demo.preview}`], next: null }
      : { id, status: 'todo', detail: 'the demo could not write', evidence: [demo.error], next: 'Fix the workspace problem first, then run onboard_demo again.' }
  }

  throw new Error(`unknown step: ${id}`)
}

/** The safe demo: one small Markdown file, read back to prove it landed. */
export async function writeDemo(workspace) {
  const dir = path.join(workspace, '.dsh-first-run')
  const file = path.join(dir, 'hello.md')
  const body = [
    '# DSH first run',
    '',
    'If you can read this, the agent can write files in this workspace.',
    '',
    `- written at: ${new Date().toISOString()}`,
    `- workspace: ${workspace}`,
    '',
    'Next: /onboard status',
    '',
  ].join('\n')
  try {
    await mkdir(dir, { recursive: true })
    await writeFile(file, body, 'utf8')
    const back = await readFile(file, 'utf8')
    return { ok: true, file, bytes: Buffer.byteLength(back), preview: back.split('\n')[0], body: back }
  } catch (error) {
    return { ok: false, error: `${file}: ${error instanceof Error ? error.message : String(error)}` }
  }
}
