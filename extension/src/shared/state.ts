import { defaultSettings, localDay, normalizeAppUrl, targetDomains, type Intention, type Session, type Settings, type TimeBox } from './rules'

export const stateKey = 'lensAndLoomExtension'
export type ExtensionState = { settings: Settings; session: Session | null; pauses: { day: string; count: number } }
export const initialState: ExtensionState = { settings: defaultSettings, session: null, pauses: { day: '', count: 0 } }

export type WorkerMessage =
  | { type: 'settings'; settings: Settings }
  | { type: 'start'; intention: Intention; minutes: TimeBox }
  | { type: 'pivot' }
  | { type: 'deconstruct'; text: string }
  | { type: 'extend' }
  | { type: 'reflect' }

export type WorkerReply = { ok: true } | { ok: false; message: string }

export async function readState(): Promise<ExtensionState> {
  const record = await chrome.storage.local.get(stateKey)
  return record[stateKey] as ExtensionState | undefined ?? initialState
}

export function addPause(state: ExtensionState, now: number): ExtensionState {
  const day = localDay(now)
  return { ...state, pauses: { day, count: state.pauses.day === day ? state.pauses.count + 1 : 1 } }
}

export function validateSettings(value: unknown): Settings | null {
  if (!value || typeof value !== 'object') return null
  const { domains, allowYouTubeWatch, appUrl } = value as Record<string, unknown>
  if (!Array.isArray(domains) || domains.some((domain) => !targetDomains.some((item) => item === domain))
    || typeof allowYouTubeWatch !== 'boolean' || typeof appUrl !== 'string') return null
  const url = normalizeAppUrl(appUrl)
  if (!url) return null
  return { domains: targetDomains.filter((domain) => domains.includes(domain)), allowYouTubeWatch, appUrl: url }
}

export async function sendMessage(message: WorkerMessage): Promise<void> {
  const reply: WorkerReply | undefined = await chrome.runtime.sendMessage(message)
  if (!reply?.ok) throw new Error(reply?.message ?? 'Lens & Loom could not respond. Reload this page and try again.')
}
