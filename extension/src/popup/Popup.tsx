import { useEffect, useState } from 'react'
import { ArrowUpRight, Focus, Timer } from 'lucide-react'
import { localAppUrl, localDay, normalizeAppUrl, productionAppUrl, sessionPhase, targetDomains, type Settings } from '../shared/rules'
import { initialState, readState, sendMessage, stateKey, type ExtensionState } from '../shared/state'

export function Popup() {
  const [state, setState] = useState(initialState)
  const [ready, setReady] = useState(false)
  const [pending, setPending] = useState(false)
  const [appUrl, setAppUrl] = useState(localAppUrl)
  const [status, setStatus] = useState('')
  const [now, setNow] = useState(Date.now)
  const { settings, pauses, session } = state
  const production = settings.appUrl === productionAppUrl
  const count = pauses.day === localDay(now) ? pauses.count : 0

  useEffect(() => {
    let current = true
    let changed = false
    const onChange: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (changes, area) => {
      if (area !== 'local' || !changes[stateKey]) return
      changed = true
      setState(changes[stateKey].newValue as ExtensionState | undefined ?? initialState)
      setReady(true)
    }
    chrome.storage.onChanged.addListener(onChange)
    void readState().then((value) => {
      if (current && !changed) setState(value)
      if (current) setReady(true)
    }).catch(() => {
      if (current) setStatus('Could not load Lens & Loom settings.')
    })
    const tick = window.setInterval(() => setNow(Date.now()), 1000)
    return () => {
      current = false
      chrome.storage.onChanged.removeListener(onChange)
      window.clearInterval(tick)
    }
  }, [])

  useEffect(() => { setAppUrl(settings.appUrl) }, [settings.appUrl])

  async function save(next: Settings) {
    if (pending || !ready) return
    setPending(true)
    setStatus('')
    try {
      await sendMessage({ type: 'settings', settings: next })
      setStatus('Preferences saved.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not save preferences.')
    } finally {
      setPending(false)
    }
  }

  const phase = sessionPhase(session, now)
  const remaining = phase === 'running' && session ? Math.ceil((session.endsAt - now) / 1000) : 0
  const timestamp = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0')

  return (
    <main>
      <header><span className="mark"><Focus size={20} aria-hidden="true" /></span><h1>Lens &amp; Loom</h1></header>
      <section className="summary" aria-labelledby="pauses">
        <Timer size={19} aria-hidden="true" />
        <div><h2 id="pauses">Today’s mindful pauses</h2><p>Times you started a session or chose the workspace.</p></div>
        <strong>{ready ? count : '–'}</strong>
        {phase !== 'idle' && <p className="phase">{phase === 'running' ? 'Session in progress · ' + timestamp + ' left' : 'Your reflection is ready on the feed.'}</p>}
      </section>
      <fieldset disabled={!ready || pending} className="sites">
        <legend>Pause on these sites</legend>
        <div className="targets">{targetDomains.map((domain) => (
          <label key={domain}><input type="checkbox" checked={settings.domains.includes(domain)} onChange={(event) => {
            const domains = event.target.checked ? [...settings.domains, domain] : settings.domains.filter((item) => item !== domain)
            void save({ ...settings, domains })
          }} /> {domain}</label>
        ))}</div>
        <label className="watch"><input type="checkbox" checked={settings.allowYouTubeWatch} disabled={!settings.domains.includes('youtube.com')}
          onChange={(event) => void save({ ...settings, allowYouTubeWatch: event.target.checked })} /> Allow direct YouTube watch links</label>
      </fieldset>
      <form onSubmit={(event) => {
        event.preventDefault()
        const normalized = normalizeAppUrl(appUrl)
        if (!normalized) { setStatus('Enter an HTTPS or localhost URL.'); return }
        setAppUrl(normalized)
        void save({ ...settings, appUrl: normalized })
      }}>
        <fieldset disabled={!ready || pending}>
          <legend>Companion web app</legend>
          <label htmlFor="companion-url">App URL</label>
          <div className="url-row"><input id="companion-url" type="url" required value={appUrl} onChange={(event) => setAppUrl(event.target.value)} /><button type="submit">Save</button></div>
          <div className="links">
            <button type="button" className="text-button" onClick={() => {
              const appUrl = production ? localAppUrl : productionAppUrl
              void save({ ...settings, appUrl })
            }}>{production ? 'Use localhost' : 'Use production URL'}</button>
            <a href={settings.appUrl} target="_blank" rel="noreferrer">Open workspace <ArrowUpRight size={14} aria-hidden="true" /></a>
          </div>
        </fieldset>
      </form>
      <p role="status" className="status">{status}</p>
    </main>
  )
}
