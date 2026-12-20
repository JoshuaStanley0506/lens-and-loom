import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, Download, Share2, X } from 'lucide-react'
import type { Analysis } from '../engine/analyzer'
import { encodeShareCard, excerpt, hookLabels, shareLimits, shareUrl, type ShareCard } from '../utils/shareCodec'
import { cardPng, renderShareCard, type CardRatio, type CardTheme } from '../utils/shareImage'

export type ShareSource = ShareCard | { text: string; analysis: Analysis; notes: string[] }

function snapshotFrom(source: ShareSource): ShareCard {
  if ('version' in source) return source
  const { text, analysis, notes } = source
  const hooks: ShareCard['hooks'] = analysis.hooks.map(({ kind }) => kind)
  if (!analysis.verification.hasSourceLink) hooks.push('Missing source')
  return {
    version: 1, claim: excerpt(text, shareLimits.claim), theme: analysis.theme, hooks,
    verification: excerpt(analysis.verification.questions[0], shareLimits.verification),
    steelman: excerpt(notes.find((note) => note.trim()) ?? '', shareLimits.steelman),
    curiosity: excerpt(analysis.curiosity.questions[0], shareLimits.curiosity),
    pivot: 'curiosity',
  }
}

export function ShareCardModal({ source, onDismiss }: { source: ShareSource; onDismiss: () => void }) {
  const [base] = useState(() => snapshotFrom(source))
  const [ratio, setRatio] = useState<CardRatio>('portrait')
  const [theme, setTheme] = useState<CardTheme>('paper')
  const [includeNote, setIncludeNote] = useState(!!base.steelman)
  const [selection, setSelection] = useState(base.pivot === 'steelman' ? 'note:0' : 'question:0')
  const [questionIndex, setQuestionIndex] = useState(0)
  const [status, setStatus] = useState('')
  const [image, setImage] = useState<{ file: File; snapshot: ShareCard; ratio: CardRatio; theme: CardTheme } | null>(null)
  const [imageError, setImageError] = useState('')
  const [link, setLink] = useState<{ url: string; snapshot: ShareCard } | null>(null)
  const [linkError, setLinkError] = useState('')
  const [showLink, setShowLink] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const linkInput = useRef<HTMLInputElement>(null)

  const questions = useMemo(() => 'version' in source ? [base.curiosity] : source.analysis.curiosity.questions, [base, source])
  const notes = useMemo(() => ('version' in source ? [base.steelman] : source.notes)
    .filter((note) => note.trim()).map((note) => excerpt(note, shareLimits.steelman)), [base, source])
  const choice = selection.split(':')[0]
  const snapshot = useMemo((): ShareCard => {
    const index = Number(selection.split(':')[1])
    const useNote = includeNote && choice === 'note' && !!notes[index]
    return {
      ...base,
      curiosity: excerpt(questions[questionIndex] || base.curiosity, shareLimits.curiosity),
      steelman: includeNote ? (useNote ? notes[index] : base.steelman) : '',
      pivot: useNote ? 'steelman' : 'curiosity',
    }
  }, [base, choice, includeNote, notes, questionIndex, questions, selection])
  const file = image?.snapshot === snapshot && image.ratio === ratio && image.theme === theme ? image.file : null
  const url = link?.snapshot === snapshot ? link.url : ''

  useEffect(() => {
    const element = dialog.current
    const trigger = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  useEffect(() => {
    const element = canvas.current
    if (!element) return
    let current = true
    setImageError('')
    async function prepare(element: HTMLCanvasElement) {
      try {
        renderShareCard(element, snapshot, ratio, theme)
        const png = await cardPng(element)
        if (current) setImage({ file: new File([png], 'lens-and-loom-deconstruction.png', { type: 'image/png' }), snapshot, ratio, theme })
      } catch {
        if (current) setImageError('This browser could not render the PNG.')
      }
    }
    void prepare(element)
    return () => { current = false }
  }, [snapshot, ratio, theme])

  useEffect(() => {
    let current = true
    setLinkError('')
    void encodeShareCard(snapshot).then((encoded) => {
      if (current) setLink({ url: shareUrl(window.location.href, encoded), snapshot })
    }).catch(() => {
      if (current) setLinkError('This browser could not create the shareable link.')
    })
    return () => { current = false }
  }, [snapshot])

  useEffect(() => {
    if (!showLink) return
    linkInput.current?.focus()
    linkInput.current?.select()
  }, [showLink])

  function changePreference(change: () => void) {
    setStatus('')
    setShowLink(false)
    change()
  }

  async function copyLink() {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setStatus('Link copied')
    } catch {
      if (showLink) {
        linkInput.current?.focus()
        linkInput.current?.select()
      }
      setShowLink(true)
      setStatus('Link selected. Copy it to share.')
    }
  }

  function downloadPng() {
    if (!file) return
    const href = URL.createObjectURL(file)
    const anchor = document.createElement('a')
    anchor.href = href
    anchor.download = file.name
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(href), 1000)
  }

  async function shareImage() {
    if (!file) return
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setStatus('Image sharing is unavailable. Use Download PNG to save the card.')
    }
  }

  const nativeShare = !!file && !!navigator.share && navigator.canShare?.({ files: [file] }) === true
  const pivot = snapshot.pivot === 'steelman' ? snapshot.steelman : snapshot.curiosity

  return (
    <dialog className="share-dialog" ref={dialog} aria-labelledby="share-title"
      onCancel={(event) => { event.preventDefault(); onDismiss() }}>
      <div className="share-dialog-heading">
        <div><h2 id="share-title">Share a deconstruction</h2><p>Choose what goes on the card and how it looks.</p></div>
        <button className="share-close" type="button" autoFocus onClick={onDismiss} aria-label="Close share dialog"><X size={20} aria-hidden="true" /></button>
      </div>
      <div className="share-editor">
        <div className="share-preview">
          <canvas ref={canvas} role="img" aria-label={[
            'Deconstructed with Lens & Loom.', 'The claim: ' + snapshot.claim,
            'Attention hooks: ' + (snapshot.hooks.map((hook) => hookLabels[hook]).join(', ') || 'None flagged'),
            'The missing question: ' + snapshot.verification, 'Curiosity pivot: ' + pivot,
          ].join(' ')} />
        </div>
        <div className="share-controls">
          <fieldset>
            <legend>Aspect ratio</legend>
            <div className="share-choices">
              <label className="choice"><input type="radio" name="share-ratio" checked={ratio === 'portrait'} onChange={() => changePreference(() => setRatio('portrait'))} /> 4:5 Portrait</label>
              <label className="choice"><input type="radio" name="share-ratio" checked={ratio === 'square'} onChange={() => changePreference(() => setRatio('square'))} /> 1:1 Square</label>
            </div>
          </fieldset>
          <fieldset>
            <legend>Card theme</legend>
            <div className="share-choices">
              <label className="choice"><input type="radio" name="share-theme" checked={theme === 'paper'} onChange={() => changePreference(() => setTheme('paper'))} /> Warm Paper</label>
              <label className="choice"><input type="radio" name="share-theme" checked={theme === 'slate'} onChange={() => changePreference(() => setTheme('slate'))} /> Deep Slate</label>
            </div>
          </fieldset>
          <div className="field">
            <label htmlFor="share-pivot">Curiosity pivot</label>
            <select id="share-pivot" value={selection} onChange={(event) => changePreference(() => {
              const value = event.target.value
              setSelection(value)
              if (value.startsWith('question:')) setQuestionIndex(Number(value.split(':')[1]))
            })}>
              <optgroup label="Research questions">{questions.map((question, index) =>
                <option key={'question:' + index} value={'question:' + index}>{question}</option>)}</optgroup>
              {includeNote && !!notes.length && <optgroup label="Steelman notes">{notes.map((note, index) =>
                <option key={'note:' + index} value={'note:' + index}>{note}</option>)}</optgroup>}
            </select>
          </div>
          {!!notes.length && <label className="share-note">
            <input type="checkbox" checked={includeNote} onChange={(event) => changePreference(() => {
              setIncludeNote(event.target.checked)
              if (!event.target.checked && choice === 'note') setSelection('question:' + questionIndex)
            })} />
            Include a steelman note in the link
          </label>}
          <p className="share-disclosure">Anyone with the link can read the included text.</p>
          <div className="share-buttons">
            <button className="button primary" type="button" disabled={!file} onClick={downloadPng}><Download size={16} aria-hidden="true" /> Download PNG</button>
            {nativeShare && <button className="button secondary" type="button" onClick={() => void shareImage()}><Share2 size={16} aria-hidden="true" /> Share Image</button>}
            <button className="button secondary" type="button" disabled={!url} onClick={() => void copyLink()}>
              {status === 'Link copied' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} Copy Shareable Link
            </button>
          </div>
          {showLink && <div className="field"><label htmlFor="share-link">Shareable link</label><input id="share-link" ref={linkInput} value={url} readOnly /></div>}
          <p className="share-status" role="status">{status || imageError || linkError}</p>
        </div>
      </div>
    </dialog>
  )
}
