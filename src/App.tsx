import { useCallback, useEffect, useRef, useState } from 'react'
import { LockKeyhole } from 'lucide-react'
import { readReflection } from '../extension/src/shared/rules'
import { ExtensionReflectionView } from './components/ExtensionReflectionView'
import type { ReflectionAnswers } from './components/ReflectionFields'
import { DeconstructView } from './components/DeconstructView'
import { formatRemaining, MindfulSessionView } from './components/MindfulSessionView'
import { getView, Navbar } from './components/Navbar'
import { VaultView } from './components/VaultView'
import { ShareCardModal, type ShareSource } from './components/ShareCardModal'
import { SharedCardLanding } from './components/SharedCardLanding'
import { readShareLink, type ShareCard } from './utils/shareCodec'
import { blankSession, emptyVault, hasSharedCard, loadVault, recordClaim, saveVault, storageKey, type Card, type Draft, type Intention, type Vault } from './storage/vaultStore'

function readVault() {
  try {
    return { vault: loadVault(), error: '' }
  } catch {
    return { vault: emptyVault(), error: 'Saved data could not be opened. Changes stay in this tab until you import a backup or reset data.' }
  }
}

function newId() {
  return Array.from(window.crypto.getRandomValues(new Uint32Array(4)), (value) => value.toString(16).padStart(8, '0')).join('')
}

const extensionIntentions = {
  learn: 'Learn a Specific Topic',
  messages: 'Connect with Friends',
  break: 'Intentional Break',
} satisfies Record<string, Intention>

function workspaceHash(hash: string) {
  return hash === '#deconstruct' || hash === '#session' || hash === '#vault'
}

function incomingShare() {
  const { hash, search } = window.location
  return !workspaceHash(hash) && new URLSearchParams(search).has('card') ? search : ''
}

export function App() {
  const [initial] = useState(readVault)
  const [vault, setVault] = useState(initial.vault)
  const vaultRef = useRef(vault)
  const [storageMessage, setStorageMessage] = useState(initial.error)
  const storageLocked = useRef(!!initial.error)
  const [view, setView] = useState(getView)
  const [extensionReflection, setExtensionReflection] = useState(() => readReflection(window.location.search))
  const [shareSearch, setShareSearch] = useState(incomingShare)
  const [shareResult, setShareResult] = useState<{ search: string; card: ShareCard | null } | null>(null)
  const [shareSource, setShareSource] = useState<ShareSource | null>(null)
  const [now, setNow] = useState(Date.now)
  const [message, setMessage] = useState('')
  const audioContext = useRef<AudioContext | null>(null)
  const main = useRef<HTMLElement>(null)
  const sharePending = !!shareSearch && shareResult?.search !== shareSearch
  const sharedCard = shareSearch && shareResult?.search === shareSearch ? shareResult.card : null
  const page = shareSearch || view
  const currentPage = useRef(page)

  const commit = useCallback((next: Vault, replace = false) => {
    if (!storageLocked.current || replace) {
      try {
        saveVault(next)
        storageLocked.current = false
        setStorageMessage('')
      } catch {
        setStorageMessage('This browser could not save your changes. Export JSON from the vault to keep a backup.')
        if (replace) return false
      }
    }
    vaultRef.current = next
    setVault(next)
    return true
  }, [])

  const update = useCallback((makeNext: (current: Vault) => Vault) => commit(makeNext(vaultRef.current)), [commit])
  const analyzeDraft = useCallback((draft: Draft) => {
    update((current) => ({ ...recordClaim(current, draft.text), draft }))
  }, [update])

  useEffect(() => {
    const onRoute = () => {
      const url = new URL(window.location.href)
      if (workspaceHash(url.hash) && url.searchParams.has('card')) {
        url.searchParams.delete('card')
        window.history.replaceState(window.history.state, '', url)
      }
      setMessage('')
      setShareSource(null)
      setShareSearch(incomingShare())
      setExtensionReflection(readReflection(url.search))
      setView(getView())
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key !== storageKey || event.storageArea !== window.localStorage) return
      const saved = readVault()
      if (saved.error) {
        storageLocked.current = true
        setStorageMessage(saved.error)
        return
      }
      storageLocked.current = false
      vaultRef.current = saved.vault
      setVault(saved.vault)
      setStorageMessage('')
    }
    window.addEventListener('hashchange', onRoute)
    window.addEventListener('popstate', onRoute)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('hashchange', onRoute)
      window.removeEventListener('popstate', onRoute)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  useEffect(() => {
    if (currentPage.current !== page) {
      main.current?.focus()
      window.scrollTo(0, 0)
      currentPage.current = page
    }
  }, [page])

  useEffect(() => {
    if (!shareSearch) return
    let current = true
    void readShareLink(shareSearch).then((card) => {
      if (current) setShareResult({ search: shareSearch, card })
    })
    return () => { current = false }
  }, [shareSearch])

  const running = vault.session.running
  const active = !!running && running.endedAt === null
  const deadline = running ? running.startedAt + running.minutes * 60_000 : 0
  const remaining = Math.max(0, Math.ceil((deadline - now) / 1000))

  const finish = useCallback((timestamp: number) => {
    const current = vaultRef.current
    const session = current.session.running
    if (!session || session.endedAt !== null) return
    const end = session.startedAt + session.minutes * 60_000
    commit({
      ...current, session: {
        ...current.session, running: { ...session, endedAt: Math.max(session.startedAt, Math.min(timestamp, end)) },
      },
    })
    setMessage('Session complete. Your check-in is ready.')
    const audio = audioContext.current
    if (timestamp >= end && audio?.state === 'running') {
      const time = audio.currentTime
      for (const [offset, frequency] of [[0, 523.25], [0.18, 659.25]]) {
        const tone = audio.createOscillator()
        const envelope = audio.createGain()
        tone.type = 'sine'
        tone.frequency.value = frequency
        tone.connect(envelope).connect(audio.destination)
        envelope.gain.setValueAtTime(0, time + offset)
        envelope.gain.linearRampToValueAtTime(0.075, time + offset + 0.04)
        envelope.gain.exponentialRampToValueAtTime(0.001, time + offset + 0.5)
        tone.start(time + offset)
        tone.stop(time + offset + 0.52)
      }
    }
  }, [commit])

  useEffect(() => {
    if (!active) return
    function tick() {
      const timestamp = Date.now()
      setNow((previous) =>
        Math.ceil((deadline - previous) / 1000) === Math.ceil((deadline - timestamp) / 1000) ? previous : timestamp,
      )
      if (timestamp >= deadline) finish(timestamp)
    }
    tick()
    const interval = window.setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [active, deadline, finish])

  useEffect(() => {
    document.title = active
      ? formatRemaining(remaining) + ' · Lens & Loom'
      : running ? 'Check-in ready · Lens & Loom' : sharedCard ? 'Shared deconstruction · Lens & Loom' : 'Lens & Loom'
  }, [active, remaining, running, sharedCard])

  useEffect(() => () => { void audioContext.current?.close().catch(() => undefined) }, [])

  function startSession() {
    const { session } = vaultRef.current
    if (session.running || (session.intention === 'Custom Goal' && !session.goal.trim())) return
    try {
      if (window.AudioContext) {
        audioContext.current ??= new AudioContext()
        void audioContext.current.resume().catch(() => undefined)
      }
    } catch {
      // The visual completion works without Web Audio.
    }
    const startedAt = Date.now()
    setNow(startedAt)
    setMessage('')
    update((current) => ({ ...current, session: {
      ...session,
      running: { intention: session.intention, goal: session.goal.trim(), minutes: session.minutes, startedAt, endedAt: null },
      mood: '', takeaway: '', intentional: null,
    } }))
  }

  function saveReflection() {
    const { running, mood, intentional, takeaway, intention, minutes, goal } = vaultRef.current.session
    if (!running || running.endedAt === null || !mood || intentional === null) return
    const entry = { ...running, id: newId(), endedAt: running.endedAt, mood, intentional, takeaway: takeaway.trim() }
    update((current) => ({ ...current, sessions: [entry, ...current.sessions], session: { ...blankSession(), intention, minutes, goal } }))
    setMessage('Reflection saved to your vault.')
  }

  function dismissExtensionReflection() {
    const url = new URL(window.location.href)
    for (const name of ['reflection', 'intention', 'minutes', 'started', 'ended']) url.searchParams.delete(name)
    window.history.replaceState(window.history.state, '', url)
    setExtensionReflection(null)
  }

  function saveExtensionReflection({ mood, intentional, takeaway }: ReflectionAnswers) {
    if (!extensionReflection || !mood || intentional === null) return
    const { id, intention, minutes, startedAt, endsAt } = extensionReflection
    const entry = { id: 'extension:' + id, intention: extensionIntentions[intention], goal: '', minutes,
      startedAt, endedAt: endsAt, mood, intentional, takeaway: takeaway.trim() }
    update((current) => current.sessions.some((session) => session.id === entry.id)
      ? current
      : { ...current, sessions: [entry, ...current.sessions] })
    dismissExtensionReflection()
    setMessage('Reflection saved to your vault.')
  }

  function saveCard(draft: Draft) {
    if (!draft.analyzed || !draft.text.trim()) return
    const text = draft.text.trim()
    update((current) => {
      const existing = current.cards.find((card) => !card.example && !card.shared && card.text === text && card.platform === draft.platform && card.sourceDomain === draft.sourceDomain)
      const card: Card = existing ? { ...existing, notes: draft.notes }
        : { id: newId(), text, platform: draft.platform, sourceDomain: draft.sourceDomain, notes: draft.notes, completed: false, savedAt: new Date().toISOString() }
      return { ...current, cards: existing ? current.cards.map((item) => item.id === existing.id ? card : item) : [card, ...current.cards] }
    })
    setMessage('Curiosity card saved to your vault.')
  }

  function saveSharedCard(shared: ShareCard) {
    if (hasSharedCard(vaultRef.current, shared)) return
    const card: Card = {
      id: newId(), text: shared.claim, platform: '', notes: ['', '', ''], shared,
      savedAt: new Date().toISOString(), completed: false,
    }
    update((current) => ({ ...current, cards: [card, ...current.cards] }))
    setMessage('Shared card saved to your vault.')
  }

  const showWorkspace = !sharePending && !sharedCard
  return (
    <>
      <a className="skip-link" href="#main" onClick={(event) => { event.preventDefault(); main.current?.focus() }}>Skip to content</a>
      <Navbar view={showWorkspace ? view : undefined} />
      <main className="shell main-shell" id="main" tabIndex={-1} ref={main}>
        {storageMessage && <p className="storage-warning" role="status">{storageMessage}</p>}
        {sharePending && <p className="storage-warning" role="status">Opening shared deconstruction…</p>}
        {shareSearch && showWorkspace && <p className="storage-warning" role="status">This shared card link is incomplete or invalid. You can still deconstruct a post below.</p>}
        {sharedCard && <SharedCardLanding card={sharedCard} saved={hasSharedCard(vault, sharedCard)} onSave={() => saveSharedCard(sharedCard)} />}
        {showWorkspace && view === 'deconstruct' && <DeconstructView draft={vault.draft} cards={vault.cards}
          onDraft={(draft) => update((current) => ({ ...current, draft }))}
          onAnalyze={analyzeDraft}
          onSave={saveCard} onShare={setShareSource} />}
        {showWorkspace && view === 'session' && extensionReflection && <ExtensionReflectionView key={extensionReflection.id}
          reflection={extensionReflection} saved={vault.sessions.some((session) => session.id === 'extension:' + extensionReflection.id)}
          onSave={saveExtensionReflection} onDismiss={dismissExtensionReflection} />}
        {showWorkspace && view === 'session' && !extensionReflection && <MindfulSessionView workspace={vault.session} remaining={remaining}
          onChange={(session) => update((current) => ({ ...current, session }))}
          onStart={startSession} onStop={() => finish(Date.now())} onSave={saveReflection} />}
        {showWorkspace && view === 'vault' && <VaultView vault={vault} onShare={setShareSource}
          onToggle={(id) => update((current) => ({ ...current, cards: current.cards.map((card) => card.id === id ? { ...card, completed: !card.completed } : card) }))}
          onReset={() => commit(emptyVault(), true)} onRestore={(backup) => commit(backup, true)} />}
      </main>
      <footer className="site-footer">
        <div className="shell footer-inner">
          <span className="footer-brand">Lens <em>&</em> Loom</span>
          <span><LockKeyhole size={14} aria-hidden="true" /> Your work is stored in this browser.</span>
        </div>
      </footer>
      {shareSource && <ShareCardModal source={shareSource} onDismiss={() => setShareSource(null)} />}
      {message && <p className="status-toast" role="status">{message}<button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}>×</button></p>}
    </>
  )
}
