import { useEffect, useRef, useState, type ReactNode } from 'react'
import { hostnameOf, matchesDomain } from '../../extension/src/shared/rules'
import { ArrowDown, ArrowRight, Bookmark, BookOpen, Check, ChevronDown, Compass, ExternalLink, FileText, Flame, MessageSquare, ScanSearch, Search, Share2, ShieldCheck, Sparkles, type LucideIcon } from 'lucide-react'
import { analyzePost } from '../engine/analyzer'
import { platforms, samples } from '../engine/samples'
import type { Card, Draft } from '../storage/vaultStore'
import { PageHeading } from './PageHeading'
import type { ShareSource } from './ShareCardModal'

const results = [
  { title: 'Emotional & attention hooks', short: 'Attention hooks', detail: 'Spot language designed to pull you in.', Icon: Flame },
  { title: 'Missing context & verification', short: 'Verification checklist', detail: 'Find what’s missing and where to look.', Icon: Search },
  { title: 'Steelman counter-perspective', short: 'Counter-perspective', detail: 'Try the strongest case for another view.', Icon: MessageSquare },
  { title: '5-minute curiosity rabbit hole', short: 'Curiosity rabbit hole', detail: 'Leave with a question and a small action.', Icon: Compass },
] as const

const sampleIcons = [Flame, ScanSearch, ArrowRight, MessageSquare]

function platformForDomain(domain: string): Draft['platform'] {
  if (matchesDomain(domain, 'youtube.com')) return 'YouTube'
  if (matchesDomain(domain, 'instagram.com')) return 'Instagram'
  if (matchesDomain(domain, 'x.com') || matchesDomain(domain, 'twitter.com')) return 'X'
  if (matchesDomain(domain, 'reddit.com')) return 'Reddit'
  return domain ? 'Other' : ''
}

function ResultCard({ index, children }: { index: number; children: ReactNode }) {
  const { Icon, title } = results[index]
  return (
    <article className="panel result-card">
      <div className="result-header"><span className="icon-box"><Icon size={20} aria-hidden="true" /></span><h3>{title}</h3></div>
      {children}
    </article>
  )
}

export function DeconstructView({ draft, cards, onDraft, onAnalyze, onSave, onShare }: {
  draft: Draft; cards: Card[]; onDraft: (draft: Draft) => void; onAnalyze: (draft: Draft) => void; onSave: (draft: Draft) => void; onShare: (source: ShareSource) => void
}) {
  const resultsHeading = useRef<HTMLHeadingElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const [status, setStatus] = useState('')
  const analysis = draft.analyzed ? analyzePost(draft.text) : null
  const existing = cards.find((card) => !card.example && !card.shared && card.text === draft.text.trim() && card.platform === draft.platform && card.sourceDomain === draft.sourceDomain)
  const saved = !!existing && existing.notes.every((note, index) => note === draft.notes[index])

  useEffect(() => {
    const url = new URL(window.location.href)
    const prefill = url.searchParams.get('prefill')
    if (prefill === null) return
    const source = (url.searchParams.get('source') ?? '').trim().toLowerCase().replace(/\.$/, '')
    const sourceDomain = source.length <= 253 && hostnameOf('https://' + source) === source ? source : ''
    const text = prefill.trim().slice(0, 6000).replace(/[\uD800-\uDBFF]$/, '')
    url.searchParams.delete('prefill')
    url.searchParams.delete('source')
    window.history.replaceState(window.history.state, '', url)
    if (!text) return
    onAnalyze({ text, platform: platformForDomain(sourceDomain), sourceDomain: sourceDomain || undefined, notes: ['', '', ''], analyzed: true })
  }, [onAnalyze])

  function analyze(next: Draft) {
    if (!next.text.trim()) {
      input.current?.focus()
      setStatus('Paste a post or claim to analyze.')
      return
    }
    setStatus('')
    onAnalyze({ ...next, analyzed: true })
    requestAnimationFrame(() => resultsHeading.current?.focus())
  }

  return (
    <>
      <PageHeading eyebrow="Digital literacy workspace" title="Deconstruct a post" description="Pause on something that caught your eye. Look closer at what it says, what it leaves out, and where your curiosity takes you next." Icon={ScanSearch} />
      <div className="workspace-grid">
        <section className="panel input-panel" aria-labelledby="post-title">
          <form onSubmit={(event) => { event.preventDefault(); analyze(draft) }}>
            <div className="panel-heading">
              <span className="icon-box"><FileText size={20} aria-hidden="true" /></span>
              <div><h2 id="post-title">The post</h2><p>Start with a post, headline, claim, or video takeaway.</p></div>
            </div>
            <div className="field">
              <label htmlFor="post-text">Post or claim</label>
              <textarea ref={input} id="post-text" rows={5} maxLength={6000} value={draft.text}
                placeholder="Paste the text or write a short summary here…"
                aria-describedby="post-count"
                onChange={(event) => {
                  setStatus('')
                  onDraft({ ...draft, text: event.target.value, analyzed: false })
                }} />
              <span className="character-count" id="post-count">{draft.text.length.toLocaleString()} / 6,000 characters</span>
            </div>
            <div className="form-actions">
              <div className="field source-field">
                <label htmlFor="platform">Source platform <span className="optional">Optional</span></label>
                <div className="select-wrap">
                  <select id="platform" value={draft.platform} onChange={(event) => onDraft({ ...draft, platform: event.target.value as Draft['platform'] })}>
                    <option value="">Select a platform</option>
                    {platforms.map((platform) => <option key={platform}>{platform}</option>)}
                  </select>
                  <ChevronDown size={15} aria-hidden="true" />
                </div>
              </div>
              <button className="button primary" type="submit"><ScanSearch size={17} aria-hidden="true" /> Analyze post <ArrowRight className="button-arrow" size={16} aria-hidden="true" /></button>
            </div>
            {draft.sourceDomain && <p className="source-domain">Source domain · {draft.sourceDomain}</p>}
            {status && <p className="form-message" role="status">{status}</p>}
          </form>
          <div className="sample-area">
            <div className="sample-heading"><Sparkles size={15} aria-hidden="true" /><h3>Try a sample</h3></div>
            <div className="sample-list">
              {samples.map((sample, index) => {
                const Icon = sampleIcons[index]
                return <button type="button" className="sample-button" key={sample.label}
                  onClick={() => analyze({ text: sample.text, platform: sample.platform, notes: ['', '', ''], analyzed: false })}>
                  <Icon size={15} aria-hidden="true" />{sample.label}<ArrowRight className="sample-arrow" size={13} aria-hidden="true" />
                </button>
              })}
            </div>
          </div>
        </section>
        <aside className="panel guide-panel" aria-labelledby="guide-title">
          <span className="icon-box guide-icon"><BookOpen size={21} aria-hidden="true" /></span>
          <h2 id="guide-title">What you’ll uncover</h2>
          <ul className="guide-list">
            {results.map(({ short, detail, Icon }: { short: string; detail: string; Icon: LucideIcon }) => (
              <li key={short}><Icon size={18} aria-hidden="true" /><div><h3>{short}</h3><p>{detail}</p></div></li>
            ))}
          </ul>
          <p className="guide-note"><ShieldCheck size={18} aria-hidden="true" /> <span>A guide for asking better questions. Your judgment comes after checking the sources.</span></p>
        </aside>
      </div>
      {analysis && (
        <section className="results-section" aria-labelledby="results-title">
          <div className="section-heading">
            <div><p className="eyebrow"><ArrowDown size={14} aria-hidden="true" /> Your analysis</p><h2 id="results-title" tabIndex={-1} ref={resultsHeading}>A closer look</h2></div>
            <div className="analysis-actions">
              <span className="tag">{analysis.theme}</span>
              <button className="button secondary" type="button" onClick={() => onShare({ text: draft.text, notes: draft.notes, analysis })}><Share2 size={16} aria-hidden="true" /> Share card</button>
            </div>
          </div>
          <div className="results-grid">
            <ResultCard index={0}>
              {analysis.hooks.length ? <ul className="hooks-list">{analysis.hooks.map(({ kind, phrase, explanation }) =>
                <li key={kind}><div><strong>{kind}</strong> <q>{phrase}</q></div><p>{explanation}</p></li>)}</ul>
                : <p>No common attention hooks appeared in this text. Read the source and its context before deciding what the claim supports.</p>}
            </ResultCard>
            <ResultCard index={1}>
              <ul className="checklist">{analysis.verification.questions.map((question) => <li key={question}>{question}</li>)}</ul>
              <div className="search-links">
                {analysis.verification.links.map(({ label, href }) => <a key={label} className="button secondary compact" href={href} target="_blank" rel="noreferrer" aria-label={label + ' (opens a new tab)'}>{label}<ExternalLink size={13} aria-hidden="true" /></a>)}
              </div>
            </ResultCard>
            <ResultCard index={2}>
              <p>Write the strongest case a thoughtful person might make for a different interpretation.</p>
              {analysis.steelman.map(({ label, placeholder }, index) => <div className="field note-field" key={label}>
                <label htmlFor={'steelman-' + index}>{label}</label>
                <textarea id={'steelman-' + index} rows={2} maxLength={2500} placeholder={placeholder} value={draft.notes[index]}
                  onChange={(event) => {
                    const notes: Draft['notes'] = [...draft.notes]
                    notes[index] = event.target.value
                    onDraft({ ...draft, notes })
                  }} />
              </div>)}
            </ResultCard>
            <ResultCard index={3}>
              <p className="topic">{analysis.curiosity.topic}</p>
              <ol className="curiosity-list">{analysis.curiosity.questions.map((question) => <li key={question}>{question}</li>)}</ol>
              <div className="micro-action"><strong>One small action</strong><p>{analysis.curiosity.action}</p></div>
              <button className="button primary" disabled={saved} onClick={() => onSave(draft)}>
                {saved ? <Check size={17} aria-hidden="true" /> : <Bookmark size={17} aria-hidden="true" />}
                {saved ? 'Saved to Vault' : existing ? 'Update saved card' : 'Save to Curiosity Vault'}
              </button>
            </ResultCard>
          </div>
        </section>
      )}
    </>
  )
}
