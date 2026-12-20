import { ArrowRight, Bookmark, Check, ScanSearch } from 'lucide-react'
import { hookLabels, type ShareCard } from '../utils/shareCodec'
import { PageHeading } from './PageHeading'

export function SharedCardDetails({ card, heading: Heading = 'h3' }: { card: ShareCard; heading?: 'h2' | 'h3' }) {
  return (
    <div className="shared-details">
      <div><Heading>The claim</Heading><blockquote>{card.claim}</blockquote></div>
      <div><Heading>Attention hooks flagged</Heading>
        {card.hooks.length ? <ul className="shared-hooks">{card.hooks.map((hook) => <li className="tag" key={hook}>{hookLabels[hook]}</li>)}</ul> : <p>No common hooks flagged.</p>}
      </div>
      <div><Heading>The missing question</Heading><p>{card.verification}</p></div>
      <div><Heading>Curiosity pivot</Heading><p>{card.pivot === 'steelman' ? card.steelman : card.curiosity}</p></div>
      {card.pivot === 'steelman' ? <div><Heading>Follow-up research question</Heading><p>{card.curiosity}</p></div>
        : card.steelman && <div><Heading>Steelman note</Heading><p>{card.steelman}</p></div>}
    </div>
  )
}

export function SharedCardLanding({ card, saved, onSave }: { card: ShareCard; saved: boolean; onSave: () => void }) {
  return (
    <>
      <PageHeading eyebrow="Deconstructed with Lens & Loom" title="A shared deconstruction"
        description="Look closer at the claim and follow the questions it raises." Icon={ScanSearch} />
      <article className="panel shared-landing" aria-label="Shared deconstruction">
        <span className="tag">{card.theme}</span>
        <SharedCardDetails card={card} heading="h2" />
        <div className="shared-actions">
          <a className="button primary" href="#deconstruct">Try Deconstructing a Post <ArrowRight size={16} aria-hidden="true" /></a>
          {saved ? <a className="button secondary" href="#vault"><Check size={16} aria-hidden="true" /> Saved · View Vault</a>
            : <button className="button secondary" type="button" onClick={onSave}><Bookmark size={16} aria-hidden="true" /> Save to Curiosity Vault</button>}
        </div>
      </article>
    </>
  )
}
