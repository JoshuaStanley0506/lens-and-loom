export const targetDomains = ['instagram.com', 'x.com', 'twitter.com', 'youtube.com', 'reddit.com', 'linkedin.com'] as const
export type TargetDomain = typeof targetDomains[number]

export const localAppUrl = 'http://localhost:5173'
export const productionAppUrl = 'https://joshuastanley0506.github.io/lens-and-loom/'

export const intentions = {
  learn: 'Specific Search / Learning',
  messages: 'Check Messages',
  break: '5-Min Intentional Break',
} as const
export type Intention = keyof typeof intentions
export const timeBoxes = [5, 10, 15] as const
export type TimeBox = typeof timeBoxes[number]
export const minute = 60_000

export type Settings = { domains: TargetDomain[]; allowYouTubeWatch: boolean; appUrl: string }
export const defaultSettings: Settings = { domains: [...targetDomains], allowYouTubeWatch: true, appUrl: localAppUrl }

export type Reflection = {
  id: string
  intention: Intention
  minutes: TimeBox
  startedAt: number
  endsAt: number
}
export type Session = Reflection & { extended: boolean; expired: boolean }

export function isIntention(value: unknown): value is Intention {
  return typeof value === 'string' && Object.hasOwn(intentions, value)
}

export function isTimeBox(value: unknown): value is TimeBox {
  return timeBoxes.some((minutes) => minutes === value)
}

function webUrl(value: string): URL | null {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

export function hostnameOf(value: string): string {
  return webUrl(value)?.hostname.toLowerCase().replace(/\.$/, '') ?? ''
}

export function matchesDomain(hostname: string, domain: string) {
  return !!domain && (hostname === domain || hostname.endsWith('.' + domain))
}

export function trackedDomain(value: string, domains: readonly TargetDomain[] = targetDomains) {
  const hostname = hostnameOf(value)
  return domains.find((domain) => matchesDomain(hostname, domain))
}

export function shouldPause(value: string, settings: Settings) {
  const domain = trackedDomain(value, settings.domains)
  if (!domain) return false
  if (domain !== 'youtube.com') return true

  const url = new URL(value)
  const path = url.pathname.replace(/\/+$/, '') || '/'
  if (path === '/' || path === '/shorts' || path.startsWith('/shorts/')) return true
  return path === '/watch' && !!url.searchParams.get('v') && !settings.allowYouTubeWatch
}

export function normalizeAppUrl(value: string): string | null {
  const url = webUrl(value.trim())
  if (!url || url.username || url.password) return null
  if (url.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return null
  url.search = ''
  url.hash = ''
  return url.toString()
}

export function sessionPhase(session: Session | null, now: number): 'idle' | 'running' | 'expired' {
  if (!session) return 'idle'
  return session.expired || now >= session.endsAt ? 'expired' : 'running'
}

export function extendSession(session: Session | null, now: number): Session | null {
  if (!session || session.extended || sessionPhase(session, now) !== 'expired') return null
  return { ...session, endsAt: now + 5 * minute, extended: true, expired: false }
}

export function localDay(now: number) {
  const date = new Date(now)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')
}

export function buildPrefillUrl(base: string, text: string, pageUrl: string): string | null {
  const app = normalizeAppUrl(base)
  if (!app || !text.trim()) return null
  const url = new URL(app)
  url.searchParams.set('prefill', '')
  const hostname = hostnameOf(pageUrl)
  if (hostname) url.searchParams.set('source', hostname)
  // Bound the serialized URL even when its characters require UTF-8 escape sequences.
  let snippet = ''
  let budget = Math.min(6000, 7800 - url.href.length)
  for (const character of text.trim()) {
    const point = character.replace(/[\uD800-\uDFFF]/u, '\uFFFD')
    const size = encodeURIComponent(point).replace(/[!'()~]/g, '%00').length
    if (size > budget) break
    snippet += point
    budget -= size
  }
  if (!snippet.trim()) return null
  url.searchParams.set('prefill', snippet.trimEnd())
  return url.toString()
}

export function buildReflectionUrl(base: string, session: Session): string {
  const url = new URL(normalizeAppUrl(base) ?? localAppUrl)
  url.hash = 'session'
  url.search = new URLSearchParams({
    reflection: session.id, intention: session.intention, minutes: String(session.minutes),
    started: String(session.startedAt), ended: String(session.endsAt),
  }).toString()
  return url.toString()
}

export function readReflection(search: string): Reflection | null {
  const params = new URLSearchParams(search)
  const id = params.get('reflection')
  const intention = params.get('intention')
  const minutes = Number(params.get('minutes'))
  const startedAt = Number(params.get('started'))
  const endsAt = Number(params.get('ended'))
  if (!id || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) || !isIntention(intention) || !isTimeBox(minutes)
    || !Number.isSafeInteger(startedAt) || !Number.isSafeInteger(endsAt)
    || startedAt <= 0 || endsAt < startedAt + minutes * minute || endsAt > 8.64e15) return null
  return { id, intention, minutes, startedAt, endsAt }
}
