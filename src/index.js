import path from 'node:path'
import { createI18n } from './kit/i18n.js'
import { pluginDataDir } from './kit/paths.js'
import { JsonStore } from './kit/store.js'
import { createLogger, registerCommand, registerTool, workspacePath } from './kit/host.js'
import { STEPS, runStep, writeDemo } from './core/steps.js'
import { renderCheck, renderDemo, renderStatus, renderUnlock } from './core/render.js'
import { en, zh } from './i18n.js'

export const name = '@liuhange/dsh-first-run'
export const inject = ['tools', 'commands']

const DEFAULT_CONFIG = {
  profile: 'web',
  workspace: '',
  locale: 'auto',
  dataDir: '',
}

export function apply(ctx, config = {}) {
  const settings = { ...DEFAULT_CONFIG, ...config }
  const t = createI18n({ en, zh }, { locale: settings.locale }).t
  const log = createLogger(ctx, name)
  const dataDir = settings.dataDir || pluginDataDir(name)
  const store = new JsonStore(path.join(dataDir, 'state.json'), { completed: {}, createdAt: null, updatedAt: null })
  const disposers = []
  let loaded = null

  const state = async () => {
    if (!loaded) {
      const current = await store.load()
      if (!current.createdAt) {
        current.createdAt = new Date().toISOString()
        await store.save(current)
      }
      loaded = current
    }
    return loaded
  }

  const record = async (verdict, extra = {}) => {
    const current = await state()
    current.completed = { ...current.completed, [verdict.id]: { status: verdict.status, detail: verdict.detail, evidence: verdict.evidence ?? [], at: new Date().toISOString(), ...extra } }
    current.updatedAt = new Date().toISOString()
    await store.save(current)
    return current
  }

  const workspaceFor = (invocation) => settings.workspace || workspacePath(invocation)

  const check = async (step, invocation) => {
    const id = String(step ?? '').trim()
    if (!id) throw new Error(t('usage'))
    if (id !== 'unlock' && !STEPS.includes(id)) throw new Error(t('unknownStep', { step: id }))
    if (id === 'unlock') return renderUnlock(await state(), t, { profile: settings.profile })
    const verdict = await runStep(id, { env: process.env, profile: settings.profile, workspace: workspaceFor(invocation) })
    await record(verdict)
    log.info(`step ${id}: ${verdict.status}`)
    return renderCheck(verdict, t)
  }

  const demo = async (invocation) => {
    const result = await writeDemo(workspaceFor(invocation))
    if (result.ok) {
      await record({ id: 'demo', status: 'done', detail: `wrote ${result.file}`, evidence: [`${result.bytes} bytes`] })
    }
    return renderDemo(result, t)
  }

  disposers.push(
    registerCommand(ctx, {
      name: 'onboard',
      description: 'Guided first run: status of the six steps, or run one (runtime, profile, provider, workspace, demo, unlock).',
      input: '[status|runtime|profile|provider|workspace|demo|unlock|reset]',
      handler: async (raw, invocation) => {
        const step = (raw.split(/\s+/)[0] ?? 'status').toLowerCase()
        if (!step || step === 'status') return renderStatus(await state(), t, { profile: settings.profile })
        if (step === 'reset') {
          loaded = { completed: {}, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
          await store.save(loaded)
          return t('reset')
        }
        if (step === 'demo') return demo(invocation)
        if (step === 'unlock') return renderUnlock(await state(), t, { profile: settings.profile })
        return check(step, invocation)
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'onboard_status',
      description:
        'Show how far a new DSH user has got through the six first-run steps (runtime, profile, provider, workspace, demo, unlock) with the next action named. Use at the start of a session when the user seems new, or when they ask "what should I do first".',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
      async execute() {
        return renderStatus(await state(), t, { profile: settings.profile })
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'onboard_check',
      description:
        'Run one first-run check and record the result: runtime (node/dsh versions), profile (the profile exists), provider (a key or provider config is present), workspace (the folder accepts a write). Each check states what it looked at and what it found. Use before recommending installs.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          step: { type: 'string', enum: ['runtime', 'profile', 'provider', 'workspace'], description: 'Which check to run' },
        },
        required: ['step'],
      },
      async execute(args, exec) {
        return check(args.step, exec)
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'onboard_demo',
      description:
        'Run the one safe demo of a first run: write a small Markdown file into the workspace, read it back, and report the exact path and size. Needs no API key and never touches anything outside the workspace. Use to prove the agent can really write files.',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
      async execute(_args, exec) {
        return demo(exec)
      },
    }),
  )

  disposers.push(
    registerTool(ctx, {
      name: 'onboard_unlock',
      description:
        'List the six starter plugins with a pinned version range, one sentence on what each unlocks, and the exact install command per package. Normally unlocked only after the five checks pass; pass force=true to read it early.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          force: { type: 'boolean', description: 'Show the list even when earlier steps are open' },
        },
      },
      async execute(args) {
        return renderUnlock(await state(), t, { profile: settings.profile, force: args.force === true })
      },
    }),
  )

  return () => {
    for (const dispose of disposers) {
      try {
        dispose?.()
      } catch {
        // Disposal is best effort.
      }
    }
  }
}
