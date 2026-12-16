import { bullets, code, table } from '../kit/md.js'
import { STEP_TITLES, STEPS } from './steps.js'
import { FIRST_PLUGINS, installCommand } from './catalog.js'

const MARK = { done: '[x]', todo: '[ ]', warn: '[!]' }

function bar(done, total) {
  const width = 12
  const filled = Math.round((done / total) * width)
  return `${'█'.repeat(filled)}${'·'.repeat(width - filled)} ${done}/${total}`
}

/** Progress across the six steps; unknown steps show as not started. */
export function renderStatus(state, t, options = {}) {
  const profile = options.profile ?? 'web'
  const completed = state?.completed ?? {}
  const done = STEPS.filter((step) => completed[step]).length
  const total = STEPS.length
  const lines = [t('statusHead', { bar: bar(done, total), profile })]
  lines.push('')
  for (const step of STEPS) {
    const record = completed[step]
    const mark = record ? MARK.done : MARK.todo
    const detail = record?.detail ? ` — ${record.detail}` : ''
    lines.push(`${mark} ${step.padEnd(10)} ${STEP_TITLES[step]}${detail}`)
  }
  const nextStep = STEPS.find((step) => step !== 'unlock' && !completed[step]) ?? (completed.unlock ? null : 'unlock')
  lines.push('')
  if (nextStep) {
    lines.push(nextStep === 'unlock' ? t('nextUnlock') : t('nextStep', { step: nextStep }))
  } else {
    lines.push(t('allDone', { count: FIRST_PLUGINS.length }))
  }
  lines.push('', t('demoHint'))
  return lines.join('\n')
}

/** One step verdict: what was checked, what was found, what to do next. */
export function renderCheck(verdict, t) {
  const lines = [`${MARK[verdict.status] ?? MARK.todo} ${verdict.id} — ${STEP_TITLES[verdict.id] ?? verdict.id}`, '', verdict.detail]
  if (verdict.evidence?.length) lines.push('', `${t('evidence')}:`, bullets(verdict.evidence.map((item) => code(String(item).slice(0, 180)))))
  if (verdict.status === 'done') lines.push('', t('stepDone'))
  else if (verdict.next) lines.push('', `${t('next')}: ${verdict.next}`)
  return lines.join('\n')
}

/** The catalogue, with the exact install command per plugin. */
export function renderUnlock(state, t, options = {}) {
  const profile = options.profile ?? 'web'
  const completed = state?.completed ?? {}
  const missing = STEPS.filter((step) => step !== 'unlock' && !completed[step])
  const lines = []
  if (missing.length && !options.force) {
    lines.push(t('unlockBlocked', { steps: missing.join(', ') }))
    lines.push('', t('unlockForce'))
    return lines.join('\n')
  }
  lines.push(t('unlockHead', { count: FIRST_PLUGINS.length }))
  lines.push('')
  lines.push(
    table(
      [t('col.plugin'), t('col.version'), t('col.why')],
      FIRST_PLUGINS.map((plugin) => [plugin.name, plugin.version, plugin.why]),
    ),
  )
  lines.push('', t('installAll'))
  lines.push(
    bullets(FIRST_PLUGINS.map((plugin) => code(installCommand(plugin.name, profile))), '-'),
  )
  lines.push('', t('afterInstall'))
  return lines.join('\n')
}

/** Demo result, with the file it really wrote. */
export function renderDemo(demo, t) {
  if (!demo.ok) {
    return [t('demoFailed'), '', code(demo.error), '', t('demoFix')].join('\n')
  }
  return [t('demoOk', { file: demo.file, bytes: demo.bytes }), '', '```md', demo.body.trimEnd(), '```', '', t('demoNext')].join('\n')
}
