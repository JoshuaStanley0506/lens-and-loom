import { beforeEach, describe, expect, it } from 'vitest'
import { emptyVault, exportJson, exportMarkdown, getInsights, loadVault, parseVault, recordClaim, sampleVault, saveVault, storageKey } from './vaultStore'

beforeEach(() => window.localStorage.clear())

describe('vaultStore', () => {
  it('seeds only a new vault and preserves an intentionally empty vault', () => {
    expect(loadVault()).toEqual(sampleVault())
    saveVault(emptyVault())
    expect(loadVault()).toEqual(emptyVault())
  })

  it('round-trips drafts, notes, completed cards, sessions, and an active timer', () => {
    const vault = recordClaim(sampleVault(), '  Lemon WATER ')
    vault.draft = { text: 'Lemon water', platform: 'News', analyzed: true, notes: ['Note', '', ''] }
    vault.cards[0].completed = true
    vault.session.running = { intention: 'Custom Goal', goal: 'Check one source', minutes: 5, startedAt: 1200, endedAt: null }
    saveVault(vault)
    expect(parseVault(exportJson(loadVault()))).toEqual(vault)
    expect(recordClaim(vault, ' lemon   water ')).toBe(vault)
  })

  it('rejects invalid JSON, versions, dates, duplicates, and malformed nested values', () => {
    expect(() => parseVault('{')).toThrow(/valid JSON/)
    expect(() => parseVault('{"version":2}')).toThrow(/unsupported/)
    expect(() => parseVault(JSON.stringify({ ...emptyVault(), claims: ['x', 'x'] }))).toThrow(/invalid entries/)
    const vault = sampleVault()
    vault.cards[0].savedAt = 'whenever'
    expect(() => parseVault(exportJson(vault))).toThrow(/invalid entries/)
    expect(() => parseVault(JSON.stringify({ ...emptyVault(), draft: { ...emptyVault().draft, notes: ['one'] } }))).toThrow(/invalid entries/)
    expect(() => parseVault(JSON.stringify({ ...emptyVault(), session: { ...emptyVault().session, minutes: 2 } }))).toThrow(/invalid entries/)
  })

  it('reports corrupt browser data and leaves the saved bytes available', () => {
    window.localStorage.setItem(storageKey, '{')
    expect(() => loadVault()).toThrow()
    expect(window.localStorage.getItem(storageKey)).toBe('{')
  })

  it('excludes examples from insights and exports handwritten notes and completion', () => {
    const vault = recordClaim(sampleVault(), 'Software layoffs')
    expect(getInsights(vault)).toEqual({ intentional: 0, reactive: 0, themes: [], questioned: 1 })
    const [example] = vault.sessions
    vault.sessions.push(
      { ...example, id: 'own', example: false },
      { ...example, id: 'reactive', example: false, intentional: false },
    )
    vault.cards.push({ ...vault.cards[0], id: 'own-card', example: false, completed: true })
    expect(getInsights(vault)).toEqual({ intentional: 1, reactive: 1, themes: [['Technology', 1]], questioned: 1 })
    const markdown = exportMarkdown(vault)
    expect(markdown).toMatch(/\[x\] Compare two primary sources/)
    expect(markdown).toContain('Layoffs might be concentrated')
    expect(markdown).toContain('Mostly reactive')
  })
})
