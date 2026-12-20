import { useRef, useState, type ChangeEvent } from 'react'
import { Archive, ArrowDownToLine, BookOpen, Check, ChevronDown, FileJson, ListChecks, Search, Share2, Sprout, Timer, Upload } from 'lucide-react'
import { analyzePost } from '../engine/analyzer'
import { themes } from '../engine/curiosityPrompts'
import { platforms } from '../engine/samples'
import { exportJson, exportMarkdown, getInsights, parseVault, type Vault } from '../storage/vaultStore'
import { PageHeading } from './PageHeading'
import type { ShareSource } from './ShareCardModal'
import { SharedCardDetails } from './SharedCardLanding'

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function VaultView({ vault, onToggle, onRestore, onReset, onShare }: {
  vault: Vault; onToggle: (id: string) => void; onRestore: (vault: Vault) => boolean; onReset: () => boolean; onShare: (source: ShareSource) => void
}) {
  const [search, setSearch] = useState('')
  const [tag, setTag] = useState('')
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState<{ kind: 'reset' } | { kind: 'import'; vault: Vault; filename: string } | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const insights = getInsights(vault)
  const total = insights.intentional + insights.reactive
  const intentionalPercent = total ? Math.round(insights.intentional / total * 100) : 0
  const term = search.trim().toLowerCase()
  const visible = vault.cards.map((card) => {
    const analysis = card.shared ? null : analyzePost(card.text)
    const theme = card.shared?.theme ?? analysis?.theme ?? 'General'
    const detail = card.shared ? [card.shared.steelman, card.shared.curiosity, card.shared.verification] : [analysis?.curiosity.action ?? '']
    return { card, analysis, theme, detail }
  }).filter(({ card, theme, detail }) => {
    const matchesTag = !tag || tag === 'completed' && card.completed || tag === theme || tag === card.platform
    return matchesTag && (!term || [card.text, card.platform, card.sourceDomain ?? '', ...card.notes, theme, ...detail].some((text) => text.toLowerCase().includes(term)))
  })

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const selected = input.files?.[0]
    input.value = ''
    if (!selected) return
    setStatus('')
    try {
      const backup = parseVault(await selected.text())
      setPending({ kind: 'import', vault: backup, filename: selected.name })
      dialog.current?.showModal()
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not read the backup.')
    }
  }

  function confirm() {
    if (!pending) return
    const isReset = pending.kind === 'reset'
    const success = pending.kind === 'reset' ? onReset() : onRestore(pending.vault)
    dialog.current?.close()
    if (success) {
      setSearch('')
      setTag('')
      setStatus(isReset ? 'Your vault has been reset.' : 'Your backup has been restored.')
    } else {
      setStatus('The change could not be saved in this browser.')
    }
  }

  return (
    <>
      <PageHeading eyebrow="Your field notes" title="Curiosity vault" description="Return to the claims you’ve questioned, the ideas you’ve followed, and the sessions you’ve reflected on." Icon={Archive} />
      <section className="insights-grid" aria-label="Digital wellbeing insights">
        <article className="panel insight"><span className="icon-box"><Timer size={19} aria-hidden="true" /></span>
          <h2>Intentional vs. reactive</h2>
          {total ? <>
            <p className="insight-number">{intentionalPercent}% <small>intentional</small></p>
            <div className="ratio-track" aria-hidden="true"><span style={{ width: intentionalPercent + '%' }} /></div>
            <p>{insights.intentional} intentional · {insights.reactive} reactive</p>
          </> : <p>Save a reflection to see your session mix.</p>}
        </article>
        <article className="panel insight"><span className="icon-box"><Sprout size={19} aria-hidden="true" /></span>
          <h2>Top curiosity themes</h2>
          {insights.themes.length ? <ul className="theme-list">{insights.themes.map(([theme, count]) => <li key={theme}><span>{theme}</span><strong>{count}</strong></li>)}</ul> : <p>Save a card to start seeing what interests you.</p>}
        </article>
        <article className="panel insight"><span className="icon-box"><ListChecks size={19} aria-hidden="true" /></span>
          <h2>Claims questioned</h2><p className="insight-number">{insights.questioned}</p><p>Distinct posts you’ve analyzed.</p>
        </article>
      </section>

      <div className="workspace-grid vault-grid">
        <section className="panel vault-panel" aria-labelledby="cards-heading">
          <div className="panel-heading"><span className="icon-box"><BookOpen size={20} aria-hidden="true" /></span><div><h2 id="cards-heading">Saved curiosity cards</h2><p>Browse deconstructions, notes, and micro-actions.</p></div></div>
          <div className="filter-row">
            <div className="field"><label htmlFor="vault-search">Search cards</label><div className="search-field"><Search size={17} aria-hidden="true" /><input id="vault-search" type="search" value={search} placeholder="Search posts or notes…" onChange={(event) => setSearch(event.target.value)} /></div></div>
            <div className="field"><label htmlFor="tag-filter">Filter by tag</label><div className="select-wrap">
              <select id="tag-filter" value={tag} onChange={(event) => setTag(event.target.value)}>
                <option value="">All tags</option>
                <optgroup label="Themes">{themes.map((theme) => <option key={theme}>{theme}</option>)}</optgroup>
                <optgroup label="Platforms">{platforms.map((platform) => <option key={platform}>{platform}</option>)}</optgroup>
                <option value="completed">Completed micro-actions</option>
              </select><ChevronDown size={15} aria-hidden="true" />
            </div></div>
          </div>
          <div className="saved-list">
            {visible.map(({ card, analysis, theme }) => <article className="saved-card" key={card.id}>
              <div className="card-meta"><span className="tag">{theme}</span>{card.platform && <span className="tag plain">{card.platform}</span>}{card.sourceDomain && <span className="tag plain">{card.sourceDomain}</span>}{card.example && <span className="tag plain">Example</span>}{card.shared && <span className="tag plain">Shared card</span>}<time dateTime={card.savedAt}>{dateFormat.format(new Date(card.savedAt))}</time></div>
              {card.shared && <details><summary>{card.shared.claim}</summary><SharedCardDetails card={card.shared} /></details>}
              {analysis && <><details>
                <summary>{card.text.length > 145 ? card.text.slice(0, 145).trimEnd() + '…' : card.text}</summary>
                {card.text.length > 145 && <blockquote>{card.text}</blockquote>}
                <h3>Attention hooks</h3>
                {analysis.hooks.length ? <ul>{analysis.hooks.map(({ kind, phrase, explanation }) => <li key={kind}><strong>{kind}</strong> <q>{phrase}</q> {explanation}</li>)}</ul> : <p>No common attention hooks detected.</p>}
                <h3>Verification questions</h3>
                <ul>{analysis.verification.questions.map((question) => <li key={question}>{question}</li>)}</ul>
                <h3>Counter-perspective notes</h3>
                {card.notes.some((note) => note.trim()) ? <dl>{analysis.steelman.map(({ label }, index) => card.notes[index].trim() && <div key={label}><dt>{label}</dt><dd>{card.notes[index]}</dd></div>)}</dl> : <p>No notes saved.</p>}
                <h3>Curiosity questions</h3>
                <ol>{analysis.curiosity.questions.map((question) => <li key={question}>{question}</li>)}</ol>
              </details>
              <label className="completion"><input type="checkbox" checked={card.completed} onChange={() => onToggle(card.id)} /><span><strong>{card.completed ? 'Micro-action completed' : 'Micro-action'}</strong>{analysis.curiosity.action}</span>{card.completed && <Check size={17} aria-hidden="true" />}</label></>}
              <div className="saved-card-actions">
                <button className="button secondary compact" type="button" onClick={() => {
                  if (card.shared) onShare(card.shared)
                  else if (analysis) onShare({ text: card.text, notes: card.notes, analysis })
                }}><Share2 size={15} aria-hidden="true" /> Share card</button>
              </div>
            </article>)}
            {!visible.length && <p className="empty-state">{vault.cards.length ? 'No cards match your search and filters.' : 'Cards you save while deconstructing a post will appear here.'}</p>}
          </div>
        </section>

        <aside className="panel guide-panel reflection-panel" aria-labelledby="reflections-heading">
          <span className="icon-box guide-icon"><Timer size={20} aria-hidden="true" /></span>
          <h2 id="reflections-heading">Reflection history</h2>
          {vault.sessions.length ? <ul className="reflection-list">
            {vault.sessions.map((session) => <li key={session.id}>
              <div className="reflection-date"><time dateTime={new Date(session.startedAt).toISOString()}>{dateFormat.format(session.startedAt)}</time>{session.example && <span className="tag plain">Example</span>}</div>
              <h3>{session.intention}</h3><p>{session.minutes} min planned · {session.mood}</p>
              {session.goal && <p>{session.goal}</p>}
              {session.takeaway && <blockquote>{session.takeaway}</blockquote>}
              <span className="tag">{session.intentional ? 'Mostly intentional' : 'Mostly reactive'}</span>
            </li>)}
          </ul> : <p>Reflections you save after a mindful session will appear here.</p>}
        </aside>
      </div>

      <section className="panel backup-panel" aria-labelledby="backup-heading">
        <div className="panel-heading"><span className="icon-box"><FileJson size={20} aria-hidden="true" /></span><div><h2 id="backup-heading">Vault data</h2><p>Download a JSON backup to restore later, or take your saved notes with you as Markdown.</p></div></div>
        <div className="backup-actions">
          <button className="button secondary compact" onClick={() => download('lens-and-loom.json', exportJson(vault), 'application/json')}><ArrowDownToLine size={15} aria-hidden="true" /> Export JSON</button>
          <button className="button secondary compact" onClick={() => download('lens-and-loom.md', exportMarkdown(vault), 'text/markdown;charset=utf-8')}><ArrowDownToLine size={15} aria-hidden="true" /> Export Markdown</button>
          <button className="button secondary compact" onClick={() => file.current?.click()}><Upload size={15} aria-hidden="true" /> Import data</button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={readFile} />
          <button className="button secondary compact reset-button" onClick={() => { setStatus(''); setPending({ kind: 'reset' }); dialog.current?.showModal() }}>Reset data</button>
        </div>
        {status && <p className="form-message" role="status">{status}</p>}
        <dialog ref={dialog} aria-labelledby="backup-dialog-title" onClose={() => setPending(null)}>
          <h2 id="backup-dialog-title">{pending?.kind === 'import' ? 'Replace your vault?' : 'Reset your vault?'}</h2>
          <p>{pending?.kind === 'import' ? 'Importing ' + pending.filename + ' will replace your saved cards, reflections, and drafts.' : 'This will remove your saved cards, reflections, and drafts from this browser.'}</p>
          <div className="dialog-actions">
            <button className="button secondary" autoFocus onClick={() => dialog.current?.close()}>Cancel</button>
            <button className="button primary" onClick={confirm}>{pending?.kind === 'import' ? 'Replace with backup' : 'Reset vault'}</button>
          </div>
        </dialog>
      </section>
    </>
  )
}
