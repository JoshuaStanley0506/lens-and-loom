import { describe, expect, it } from 'vitest'
import { buildPrefillUrl, buildReflectionUrl, defaultSettings, extendSession, minute, normalizeAppUrl, readReflection, sessionPhase, shouldPause, trackedDomain, type Session } from './rules'

const start = Date.UTC(2026, 0, 1, 10)
const session: Session = {
  id: 'd960f147-3f2b-44d8-8875-40afd351e0d1', intention: 'learn', minutes: 5,
  startedAt: start, endsAt: start + 5 * minute, expired: false, extended: false,
}

describe('target matching', () => {
  it('matches allowed domains and subdomains at label boundaries', () => {
    expect(trackedDomain('https://youtube.com')).toBe('youtube.com')
    expect(trackedDomain('https://www.youtube.com./')).toBe('youtube.com')
    expect(trackedDomain('https://mobile.X.com/home')).toBe('x.com')
    expect(trackedDomain('https://subreddit.com')).toBeUndefined()
    expect(trackedDomain('https://youtube.com.attacker.invalid/')).toBeUndefined()
    expect(trackedDomain('https://youtube.com@attacker.invalid/')).toBeUndefined()
    expect(trackedDomain('file://youtube.com/')).toBeUndefined()
    expect(shouldPause('https://instagram.com/', { ...defaultSettings, domains: [] })).toBe(false)
  })

  it('pauses on YouTube home and Shorts while respecting the watch link setting', () => {
    for (const path of ['/', '/shorts', '/shorts/abc?feature=share']) {
      expect(shouldPause('https://m.youtube.com' + path, defaultSettings)).toBe(true)
    }
    for (const path of ['/watch?v=abc', '/results?search_query=test', '/shorts-archive', '/@channel']) {
      expect(shouldPause('https://youtube.com' + path, defaultSettings)).toBe(false)
    }
    const watchGuard = { ...defaultSettings, allowYouTubeWatch: false }
    expect(shouldPause('https://www.youtube.com/watch?v=abc', watchGuard)).toBe(true)
    expect(shouldPause('https://www.youtube.com/watch?value=abc', watchGuard)).toBe(false)
  })
})

describe('session expiry', () => {
  it('uses a wall-clock deadline and preserves a notified expiry across tabs', () => {
    expect(sessionPhase(null, start)).toBe('idle')
    expect(sessionPhase(session, session.endsAt - 1)).toBe('running')
    expect(sessionPhase(session, session.endsAt)).toBe('expired')
    expect(sessionPhase({ ...session, expired: true }, start)).toBe('expired')
  })

  it('allows one five-minute extension after expiry', () => {
    expect(extendSession(session, start)).toBeNull()
    const now = session.endsAt + minute
    const extended = extendSession(session, now)
    expect(extended).toEqual({ ...session, endsAt: now + 5 * minute, extended: true, expired: false })
    expect(extendSession(extended, now + 7 * minute)).toBeNull()
  })
})

describe('companion URLs', () => {
  it('preserves the app path and encodes selection and source without parameter injection', () => {
    const text = 'A + B & source=not-the-domain # “what?” 🍋'
    const link = buildPrefillUrl('https://example.test/app/?old=1#vault', text, 'https://www.reddit.com/r/test')
    const url = new URL(link!)
    expect(url.pathname).toBe('/app/')
    expect(url.hash).toBe('')
    expect(url.searchParams.get('prefill')).toBe(text)
    expect(url.searchParams.get('source')).toBe('www.reddit.com')
    expect(url.searchParams.get('old')).toBeNull()
  })

  it('bounds long escaped URLs and preserves complete Unicode code points', () => {
    const url = new URL(buildPrefillUrl('http://localhost:5173', '🍋%~'.repeat(3000), 'https://x.com/')!)
    expect(url.href.length).toBeLessThanOrEqual(7800)
    expect('🍋%~'.repeat(3000).startsWith(url.searchParams.get('prefill')!)).toBe(true)
    expect(buildPrefillUrl('https://example.test', ' ', '')).toBeNull()
    expect(normalizeAppUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeAppUrl('https://user:secret@example.test')).toBeNull()
    expect(normalizeAppUrl('http://example.test')).toBeNull()
  })

  it('round-trips a reflection without interfering with the built-in session router', () => {
    const link = new URL(buildReflectionUrl('https://example.test/app/', session))
    expect(link.hash).toBe('#session')
    expect(link.pathname).toBe('/app/')
    expect(readReflection(link.search)).toMatchObject({
      id: session.id, intention: 'learn', minutes: 5, startedAt: start, endsAt: session.endsAt,
    })
    link.searchParams.set('ended', String(start))
    expect(readReflection(link.search)).toBeNull()
  })
})
