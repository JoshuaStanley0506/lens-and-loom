import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { exportJson, loadVault, parseVault, saveVault } from './storage/vaultStore'
import { buildPrefillUrl, buildReflectionUrl, minute } from '../extension/src/shared/rules'
import { encodeShareCard, type ShareCard } from './utils/shareCodec'

beforeEach(() => {
  window.localStorage.clear()
  window.history.replaceState(null, '', '/')
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function navigate(hash: string) {
  act(() => {
    window.history.replaceState(null, '', '#' + hash)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

describe('Lens & Loom workflows', () => {
  it('analyzes a sample, saves its notes, and finds and completes the card in the vault', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Outrage-bait tech claim' }))
    expect(screen.getByRole('heading', { name: 'A closer look' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Google Scholar (opens a new tab)' })).toHaveAttribute('href', expect.stringContaining('scholar.google.com'))
    const note = screen.getByLabelText('A reasonable person might disagree because…')
    await user.type(note, 'The change varies by role.')
    await user.click(screen.getByRole('button', { name: 'Save to Curiosity Vault' }))
    expect(loadVault().cards[0].notes[0]).toBe('The change varies by role.')
    expect(loadVault().claims).toHaveLength(1)

    navigate('vault')
    const cards = screen.getByRole('region', { name: 'Saved curiosity cards' })
    await user.type(within(cards).getByRole('searchbox'), 'varies by role')
    const complete = within(cards).getByRole('checkbox', { name: /micro-action/i })
    await user.click(complete)
    await user.selectOptions(within(cards).getByLabelText('Filter by tag'), 'completed')
    expect(complete).toBeChecked()
    expect(loadVault().cards[0].completed).toBe(true)
  })

  it('recovers a running timer and logs an early stop with the user-selected awareness state', () => {
    const startedAt = new Date('2026-01-01T10:00:00Z')
    vi.useFakeTimers()
    vi.setSystemTime(startedAt)
    navigate('session')
    const mounted = render(<App />)
    fireEvent.click(screen.getByRole('radio', { name: /Intentional Break/ }))
    fireEvent.click(screen.getByRole('radio', { name: '5 min' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start session' }))
    expect(screen.getByRole('timer')).toHaveTextContent('5:00')
    mounted.unmount()

    vi.setSystemTime(startedAt.getTime() + 70_000)
    render(<App />)
    expect(screen.getByRole('timer')).toHaveTextContent('3:50')
    expect(document.title).toBe('3:50 · Lens & Loom')
    fireEvent.click(screen.getByRole('button', { name: 'End session' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Neutral' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Mostly reactive' }))
    fireEvent.change(screen.getByLabelText(/One thing worth remembering/), { target: { value: 'I opened the feed out of habit.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save reflection' }))
    expect(loadVault().sessions[0]).toMatchObject({
      startedAt: startedAt.getTime(), endedAt: startedAt.getTime() + 70_000, minutes: 5,
      mood: 'Neutral', intentional: false, takeaway: 'I opened the feed out of habit.',
    })
    expect(loadVault().session.running).toBeNull()
  })

  it('completes an elapsed timer on another view and keeps the check-in available', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'))
    navigate('session')
    render(<App />)
    fireEvent.click(screen.getByRole('radio', { name: '5 min' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start session' }))
    navigate('deconstruct')
    act(() => { vi.advanceTimersByTime(300_000) })
    expect(document.title).toBe('Check-in ready · Lens & Loom')
    expect(loadVault().session.running?.endedAt).toBe(Date.now())
    navigate('session')
    expect(screen.getByRole('heading', { name: 'Take a moment to check in' })).toBeVisible()
  })

  it('opens an exact shared snapshot, saves it once, and clears the link when leaving the reader', async () => {
    const card: ShareCard = {
      version: 1, claim: 'The excerpt includes a quoted emoji 🍋.', theme: 'Health', hooks: ['Outrage bait'],
      verification: 'What happened during the second trial?', steelman: 'The baseline may have shifted.',
      curiosity: 'Which outcome changed first?', pivot: 'steelman',
    }
    const payload = await encodeShareCard(card)
    window.history.replaceState(null, '', '/?card=' + payload)
    render(<App />)
    const reader = await screen.findByRole('article', { name: 'Shared deconstruction' })
    expect(within(reader).getByText(card.claim)).toBeVisible()
    expect(within(reader).getByText(card.verification)).toBeVisible()
    expect(within(reader).getByText(card.curiosity)).toBeVisible()
    expect(within(reader).getByText(card.steelman)).toBeVisible()
    fireEvent.click(within(reader).getByRole('button', { name: 'Save to Curiosity Vault' }))
    expect(within(reader).getByRole('link', { name: 'Saved · View Vault' })).toBeVisible()
    expect(parseVault(exportJson(loadVault())).cards[0].shared).toEqual(card)
    expect(loadVault().claims).toHaveLength(0)

    act(() => {
      window.history.replaceState(null, '', '/?card=' + payload + '#vault')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(window.location.search).toBe('')
    expect(screen.getByRole('heading', { name: 'Curiosity vault' })).toBeVisible()
    const saved = screen.getByRole('region', { name: 'Saved curiosity cards' })
    expect(within(saved).getByText(card.verification)).toBeInTheDocument()
    expect(within(saved).getAllByRole('button', { name: 'Share card' })).toHaveLength(2)
  })

  it('analyzes an extension prefill and records the source without keeping the query in the address bar', async () => {
    const url = new URL(buildPrefillUrl('https://example.test', 'Everyone is buying this stock now 🍋', 'https://mobile.x.com/post')!)
    window.history.replaceState(null, '', '/' + url.search)
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'A closer look' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Post or claim' })).toHaveValue('Everyone is buying this stock now 🍋')
    expect(screen.getByLabelText(/Source platform/)).toHaveValue('X')
    expect(screen.getByText('Source domain · mobile.x.com')).toBeVisible()
    expect(window.location.search).toBe('')
    expect(loadVault().draft.sourceDomain).toBe('mobile.x.com')
  })

  it('logs an extension reflection without overwriting an in-progress web timer', () => {
    const now = Date.now()
    const existing = loadVault()
    existing.session.running = { intention: 'Intentional Break', goal: '', minutes: 10, startedAt: now, endedAt: null }
    saveVault(existing)
    const link = new URL(buildReflectionUrl('https://example.test', {
      id: 'd960f147-3f2b-44d8-8875-40afd351e0d1', intention: 'messages', minutes: 5,
      startedAt: now - 5 * minute, endsAt: now, expired: true, extended: false,
    }))
    window.history.replaceState(null, '', '/' + link.search + link.hash)
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Take a moment to check in' })).toBeVisible()
    fireEvent.click(screen.getByRole('radio', { name: 'Neutral' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Mostly intentional' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save reflection' }))
    expect(loadVault().sessions[0]).toMatchObject({ intention: 'Connect with Friends', minutes: 5, endedAt: now, intentional: true })
    expect(loadVault().session.running).toEqual(existing.session.running)
    expect(window.location.search).toBe('')
  })

  it('falls back to the analyzer when a shared link cannot be decoded', async () => {
    window.history.replaceState(null, '', '/?card=broken')
    render(<App />)
    expect(await screen.findByText(/shared card link is incomplete or invalid/i)).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Deconstruct a post' })).toBeVisible()
    expect(loadVault().cards.every((card) => !card.shared)).toBe(true)
  })
})
