import { moods, type SessionWorkspace } from '../storage/vaultStore'

export type ReflectionAnswers = Pick<SessionWorkspace, 'mood' | 'intentional' | 'takeaway'>

export function ReflectionFields({ answers, onChange }: {
  answers: ReflectionAnswers
  onChange: (answers: ReflectionAnswers) => void
}) {
  return (
    <>
      <fieldset>
        <legend>How do you feel now?</legend>
        <div className="reflection-choices">
          {moods.map((option) => <label className="choice" key={option}>
            <input type="radio" name="mood" required checked={answers.mood === option} onChange={() => onChange({ ...answers, mood: option })} />
            {option}
          </label>)}
        </div>
      </fieldset>
      <fieldset>
        <legend>How did you spend the time?</legend>
        <div className="reflection-choices">
          {[true, false].map((option) => <label className="choice" key={String(option)}>
            <input type="radio" name="intentional" required checked={answers.intentional === option} onChange={() => onChange({ ...answers, intentional: option })} />
            {option ? 'Mostly intentional' : 'Mostly reactive'}
          </label>)}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor="takeaway">One thing worth remembering… <span className="optional">Optional</span></label>
        <input id="takeaway" value={answers.takeaway} maxLength={300} placeholder="Write a one-sentence takeaway." onChange={(event) => onChange({ ...answers, takeaway: event.target.value })} />
      </div>
    </>
  )
}
