import { useState } from 'react'
import { ArrowRight, Hourglass } from 'lucide-react'
import { intentions, type Reflection } from '../../extension/src/shared/rules'
import { PageHeading } from './PageHeading'
import { ReflectionFields, type ReflectionAnswers } from './ReflectionFields'

export function ExtensionReflectionView({ reflection, saved, onSave, onDismiss }: {
  reflection: Reflection
  saved: boolean
  onSave: (answers: ReflectionAnswers) => void
  onDismiss: () => void
}) {
  const [answers, setAnswers] = useState<ReflectionAnswers>({ mood: '', intentional: null, takeaway: '' })

  return (
    <>
      <PageHeading eyebrow="Browser extension session" title="Take a moment to check in"
        description="Notice how you feel and what you want to carry forward." Icon={Hourglass} />
      <section className="panel session-panel">
        {saved ? <div className="shared-actions">
          <p>This reflection is already in your vault.</p>
          <button className="button secondary" type="button" onClick={onDismiss}>Back to Mindful Session</button>
        </div> : <form onSubmit={(event) => { event.preventDefault(); onSave(answers) }}>
          <p className="eyebrow"><span /> {intentions[reflection.intention]} · {reflection.minutes} min planned</p>
          <ReflectionFields answers={answers} onChange={setAnswers} />
          <div className="analysis-actions">
            <button className="button secondary" type="button" onClick={onDismiss}>Back to Mindful Session</button>
            <button className="button primary" type="submit">Save reflection <ArrowRight size={16} aria-hidden="true" /></button>
          </div>
        </form>}
      </section>
    </>
  )
}
