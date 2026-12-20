import { analyzePost } from '../engine/analyzer'
import { samples, platforms, type Platform } from '../engine/samples'
import type { Theme } from '../engine/curiosityPrompts'
import { hookLabels, parseShareCard, type ShareCard } from '../utils/shareCodec'

export const storageKey = 'lens-and-loom:v1'
export const intentions = ['Learn a Specific Topic', 'Connect with Friends', 'Intentional Break', 'Custom Goal'] as const
export const durations = [5, 10, 15, 25] as const
export const moods = ['Energized & Curious', 'Neutral', 'Distracted / Anxious'] as const
export type Intention = typeof intentions[number]
export type Minutes = typeof durations[number]
export type Mood = typeof moods[number]
export type Draft = { text: string; platform: Platform | ''; sourceDomain?: string; notes: [string, string, string]; analyzed: boolean }
export type Card = Omit<Draft, 'analyzed'> & { id: string; savedAt: string; completed: boolean; example?: boolean; shared?: ShareCard }
export type RunningSession = { intention: Intention; goal: string; minutes: Minutes; startedAt: number; endedAt: number | null }
export type Session = RunningSession & { id: string; endedAt: number; mood: Mood; takeaway: string; intentional: boolean; example?: boolean }
export type SessionWorkspace = {
  intention: Intention; goal: string; minutes: Minutes; running: RunningSession | null;
  mood: Mood | ''; takeaway: string; intentional: boolean | null;
}
export type Vault = {
  version: 1
  cards: Card[]
  sessions: Session[]
  claims: string[]
  draft: Draft
  session: SessionWorkspace
}

export const blankDraft = (): Draft => ({ text: '', platform: '', notes: ['', '', ''], analyzed: false })
export const blankSession = (): SessionWorkspace => ({
  intention: 'Learn a Specific Topic', goal: '', minutes: 10, running: null, mood: '', takeaway: '', intentional: null,
})
export const emptyVault = (): Vault => ({ version: 1, cards: [], sessions: [], claims: [], draft: blankDraft(), session: blankSession() })

export function sampleVault(): Vault {
  const vault = emptyVault()
  const sample = samples[1]
  vault.cards.push({
    id: 'example-card', text: sample.text, platform: sample.platform,
    notes: ['Layoffs might be concentrated in a few roles.', 'Hiring and layoffs by role over the same period.', 'Data showing similar declines across most roles.'],
    savedAt: '2025-01-12T12:00:00.000Z', completed: false, example: true,
  })
  const startedAt = Date.parse('2025-01-12T13:00:00.000Z')
  vault.sessions.push({
    id: 'example-session', intention: 'Learn a Specific Topic', goal: 'Find one introduction to repairing a bike tire',
    minutes: 10, startedAt, endedAt: startedAt + 600_000, mood: 'Energized & Curious',
    takeaway: 'Checking for debris before fitting a new tube helps prevent another puncture.',
    intentional: true, example: true,
  })
  return vault
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isString = (value: unknown): value is string => typeof value === 'string'
const isNonempty = (value: unknown): value is string => isString(value) && !!value.trim()
const isFlag = (value: unknown): value is boolean => typeof value === 'boolean'
const isTimestamp = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 8.64e15
const includes = (list: readonly unknown[], value: unknown) => list.includes(value)
const isPlatform = (value: unknown) => value === '' || includes(platforms, value)
const isSourceDomain = (value: unknown) => value === undefined || isString(value) && value.length > 0 && value.length <= 253
const isNotes = (value: unknown) => Array.isArray(value) && value.length === 3 && value.every(isString)
const isExample = (value: unknown) => value === undefined || isFlag(value)
const isDate = (value: unknown) => isString(value) && Number.isFinite(Date.parse(value))

function isDraft(value: unknown): value is Draft {
  return isRecord(value) && isString(value.text) && isPlatform(value.platform) && isSourceDomain(value.sourceDomain) && isNotes(value.notes)
    && isFlag(value.analyzed) && (!value.analyzed || isNonempty(value.text))
}

function isCard(value: unknown): value is Card {
  return isRecord(value) && isNonempty(value.id) && isNonempty(value.text) && isPlatform(value.platform) && isSourceDomain(value.sourceDomain)
    && isNotes(value.notes) && isDate(value.savedAt) && isFlag(value.completed) && isExample(value.example)
    && (value.shared === undefined || parseShareCard(value.shared)?.claim === value.text)
}

function isRunning(value: unknown): value is RunningSession {
  return isRecord(value) && includes(intentions, value.intention) && isString(value.goal)
    && (value.intention !== 'Custom Goal' || isNonempty(value.goal))
    && includes(durations, value.minutes) && isTimestamp(value.startedAt)
    && (value.endedAt === null || (isTimestamp(value.endedAt) && value.endedAt >= value.startedAt))
}

function isSession(value: unknown): value is Session {
  return isRecord(value) && value.endedAt !== null
    && isNonempty(value.id) && includes(moods, value.mood) && isString(value.takeaway)
    && isFlag(value.intentional) && isExample(value.example) && isRunning(value)
}

function isSessionWorkspace(value: unknown): value is SessionWorkspace {
  return isRecord(value) && includes(intentions, value.intention) && isString(value.goal)
    && includes(durations, value.minutes) && (value.running === null || isRunning(value.running))
    && (value.mood === '' || includes(moods, value.mood)) && isString(value.takeaway)
    && (value.intentional === null || isFlag(value.intentional))
}

function haveUniqueIds(items: { id: string }[]) {
  return new Set(items.map(({ id }) => id)).size === items.length
}

export function parseVault(json: string): Vault {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    throw new Error('This file does not contain valid JSON.')
  }
  if (!isRecord(value) || value.version !== 1) throw new Error('This backup uses an unsupported Lens & Loom format.')
  if (
    !Array.isArray(value.cards) || !value.cards.every(isCard) || !haveUniqueIds(value.cards)
    || !Array.isArray(value.sessions) || !value.sessions.every(isSession) || !haveUniqueIds(value.sessions)
    || !Array.isArray(value.claims) || !value.claims.every(isNonempty) || new Set(value.claims).size !== value.claims.length
    || !isDraft(value.draft) || !isSessionWorkspace(value.session)
  ) throw new Error('This backup is incomplete or contains invalid entries.')

  const { cards, sessions, claims, draft, session } = value
  return { version: 1, cards, sessions, claims, draft, session }
}

export function loadVault(storage: Pick<Storage, 'getItem'> = window.localStorage): Vault {
  const json = storage.getItem(storageKey)
  return json === null ? sampleVault() : parseVault(json)
}

export function saveVault(vault: Vault, storage: Pick<Storage, 'setItem'> = window.localStorage) {
  storage.setItem(storageKey, JSON.stringify(vault))
}

export function exportJson(vault: Vault) {
  return JSON.stringify(vault, null, 2)
}

export function recordClaim(vault: Vault, text: string): Vault {
  const claim = text.trim().replace(/\s+/g, ' ').toLowerCase()
  return !claim || vault.claims.includes(claim) ? vault : { ...vault, claims: [...vault.claims, claim] }
}

export function hasSharedCard(vault: Vault, card: ShareCard) {
  const snapshot = JSON.stringify(card)
  return vault.cards.some((item) => item.shared && JSON.stringify(parseShareCard(item.shared)) === snapshot)
}

export function getInsights(vault: Vault) {
  const userSessions = vault.sessions.filter(({ example }) => !example)
  const intentional = userSessions.filter((session) => session.intentional).length
  const themeCounts = new Map<Theme, number>()
  for (const card of vault.cards.filter(({ example }) => !example)) {
    const theme = card.shared?.theme ?? analyzePost(card.text).theme
    themeCounts.set(theme, (themeCounts.get(theme) ?? 0) + 1)
  }
  return {
    intentional, reactive: userSessions.length - intentional,
    themes: [...themeCounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3),
    questioned: vault.claims.length,
  }
}

const quote = (value: string) => value.split(/\r?\n/).map((line) => '> ' + line).join('\n')

export function exportMarkdown(vault: Vault) {
  const insights = getInsights(vault)
  const lines = [
    '# Lens & Loom', '', '## Insights', '',
    '- Claims questioned: ' + insights.questioned,
    '- Intentional sessions: ' + insights.intentional,
    '- Reactive sessions: ' + insights.reactive,
    '- Top themes: ' + (insights.themes.map(([theme, count]) => theme + ' (' + count + ')').join(', ') || 'None yet'),
    '', '## Saved curiosity cards', '',
  ]
  for (const card of vault.cards) {
    if (card.shared) {
      const { theme, claim, hooks, verification, steelman, curiosity, pivot } = card.shared
      lines.push(
        '### ' + theme + ' (shared card)', '', quote(claim), '',
        'Attention hooks: ' + (hooks.map((hook) => hookLabels[hook]).join(', ') || 'None flagged'), '',
        'Missing question', quote(verification), '',
        pivot === 'steelman' ? 'Follow-up research question' : 'Curiosity pivot', quote(curiosity), '',
      )
      if (steelman) lines.push(pivot === 'steelman' ? 'Curiosity pivot (steelman)' : 'Steelman note', quote(steelman), '')
      continue
    }
    const { theme, hooks, verification, steelman, curiosity } = analyzePost(card.text)
    lines.push(
      '### ' + theme + (card.example ? ' (example)' : ''), '',
      'Saved ' + card.savedAt.slice(0, 10) + (card.platform ? ' · ' + card.platform : '') + (card.sourceDomain ? ' · ' + card.sourceDomain : ''), '',
      quote(card.text), '', '#### Attention hooks', '',
      ...(hooks.length ? hooks.map(({ kind, phrase, explanation }) => '- ' + kind + ' (' + phrase + ') — ' + explanation) : ['No common hooks detected.']),
      '', '#### Verification', '', ...verification.questions.map((question) => '- ' + question),
      '', '#### Counter-perspective', '',
      ...steelman.flatMap(({ label }, index) => [label, quote(card.notes[index] || '—'), '']),
      '#### Curiosity questions', '', ...curiosity.questions.map((question) => '- ' + question),
      '', '- [' + (card.completed ? 'x' : ' ') + '] ' + curiosity.action, '',
    )
  }
  if (!vault.cards.length) lines.push('No saved cards yet.', '')
  lines.push('## Session reflections', '')
  for (const session of vault.sessions) {
    lines.push(
      '### ' + new Date(session.startedAt).toISOString().slice(0, 10) + (session.example ? ' (example)' : ''), '',
      session.intention + ' · ' + session.minutes + ' min planned · ' + session.mood
        + ' · ' + (session.intentional ? 'Mostly intentional' : 'Mostly reactive'), '',
    )
    if (session.goal) lines.push(quote(session.goal), '')
    if (session.takeaway) lines.push(quote(session.takeaway), '')
  }
  if (!vault.sessions.length) lines.push('No reflections yet.', '')
  return lines.join('\n')
}
