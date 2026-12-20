import { useEffect, useRef } from 'react'
import { ArrowRight, BookOpen, Coffee, Compass, HeartHandshake, Hourglass, Play, Square, Timer } from 'lucide-react'
import { durations, intentions, moods, type SessionWorkspace } from '../storage/vaultStore'
import { PageHeading } from './PageHeading'

const intentionDetails = [
  { Icon: BookOpen, detail: 'Follow one question or idea.' },
  { Icon: HeartHandshake, detail: 'Make time for the people you care about.' },
  { Icon: Coffee, detail: 'Take a break with a clear endpoint.' },
  { Icon: Compass, detail: 'Name what you came here to do.' },
]

export function formatRemaining(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

export function MindfulSessionView({ workspace, remaining, onChange, onStart, onStop, onSave }: {
  workspace: SessionWorkspace; remaining: number; onChange: (workspace: SessionWorkspace) => void
  onStart: () => void; onStop: () => void; onSave: () => void
}) {
  const { running, intention, goal, minutes, mood, takeaway, intentional } = workspace
  const isReflecting = !!running && running.endedAt !== null
  const activityHeading = useRef<HTMLHeadingElement>(null)
  const initialPhase = useRef(running ? isReflecting ? 'reflect' : 'running' : 'setup')
  const phase = running ? isReflecting ? 'reflect' : 'running' : 'setup'

  useEffect(() => {
    if (initialPhase.current !== phase) {
      activityHeading.current?.focus()
      initialPhase.current = phase
    }
  }, [phase])

  return (
    <>
      <PageHeading eyebrow="Intentional scrolling" title="Mindful session" description="Decide what you’re here for, give it a little time, and notice how you feel when you finish." Icon={Hourglass} />
      <div className="workspace-grid">
        <section className="panel session-panel">
          {!running && <form onSubmit={(event) => { event.preventDefault(); onStart() }}>
            <h2 ref={activityHeading} tabIndex={-1}>Set an intention</h2>
            <fieldset>
              <legend>What are you here for?</legend>
              <div className="intention-grid">
                {intentions.map((option, index) => {
                  const { Icon, detail } = intentionDetails[index]
                  return <label className="choice intention-choice" key={option}>
                    <input type="radio" name="intention" checked={option === intention} onChange={() => onChange({ ...workspace, intention: option, goal: '' })} />
                    <Icon size={19} aria-hidden="true" /><span><strong>{option}</strong><small>{detail}</small></span>
                  </label>
                })}
              </div>
            </fieldset>
            {(intention === 'Custom Goal' || intention === 'Learn a Specific Topic') && <div className="field">
              <label htmlFor="session-goal">{intention === 'Custom Goal' ? 'Your goal' : 'What would you like to learn?'} {intention !== 'Custom Goal' && <span className="optional">Optional</span>}</label>
              <input id="session-goal" value={goal} maxLength={200} required={intention === 'Custom Goal'} placeholder="Find one good explanation of…" onChange={(event) => onChange({ ...workspace, goal: event.target.value })} />
            </div>}
            <fieldset>
              <legend>Time box</legend>
              <div className="duration-list">
                {durations.map((duration) => <label className="choice duration-choice" key={duration}>
                  <input type="radio" name="duration" checked={minutes === duration} onChange={() => onChange({ ...workspace, minutes: duration })} />
                  <span>{duration} min</span>
                </label>)}
              </div>
            </fieldset>
            <button className="button primary" type="submit" disabled={intention === 'Custom Goal' && !goal.trim()}><Play size={17} aria-hidden="true" /> Start session <ArrowRight size={16} aria-hidden="true" /></button>
          </form>}
          {running && !isReflecting && <div className="timer-state">
            <p className="eyebrow"><span /> {running.intention}</p>
            <h2 ref={activityHeading} tabIndex={-1}>{running.goal || 'Your session is underway'}</h2>
            <div className="timer-face" role="timer" aria-label="Time remaining" aria-live="off">{formatRemaining(remaining)}</div>
            <p>Open your feed when you’re ready. You can return here to end the session early.</p>
            <button className="button secondary" type="button" onClick={onStop}><Square size={15} aria-hidden="true" /> End session</button>
          </div>}
          {running && isReflecting && <form onSubmit={(event) => { event.preventDefault(); onSave() }}>
            <p className="eyebrow"><span /> Session complete</p>
            <h2 ref={activityHeading} tabIndex={-1}>Take a moment to check in</h2>
            <fieldset>
              <legend>How do you feel now?</legend>
              <div className="reflection-choices">
                {moods.map((option) => <label className="choice" key={option}>
                  <input type="radio" name="mood" required checked={mood === option} onChange={() => onChange({ ...workspace, mood: option })} />
                  {option}
                </label>)}
              </div>
            </fieldset>
            <fieldset>
              <legend>How did you spend the time?</legend>
              <div className="reflection-choices">
                {[true, false].map((option) => <label className="choice" key={String(option)}>
                  <input type="radio" name="intentional" required checked={intentional === option} onChange={() => onChange({ ...workspace, intentional: option })} />
                  {option ? 'Mostly intentional' : 'Mostly reactive'}
                </label>)}
              </div>
            </fieldset>
            <div className="field">
              <label htmlFor="takeaway">One thing worth remembering… <span className="optional">Optional</span></label>
              <input id="takeaway" value={takeaway} maxLength={300} placeholder="Write a one-sentence takeaway." onChange={(event) => onChange({ ...workspace, takeaway: event.target.value })} />
            </div>
            <button className="button primary" type="submit">Save reflection <ArrowRight size={16} aria-hidden="true" /></button>
          </form>}
        </section>
        <aside className="panel guide-panel">
          <span className="icon-box guide-icon"><Timer size={20} aria-hidden="true" /></span>
          <h2>A little structure</h2>
          <ol className="session-guide">
            <li><strong>Choose a purpose.</strong> Keep it small enough to remember when you open your feed.</li>
            <li><strong>Set a stopping point.</strong> The timer keeps counting when you switch tabs.</li>
            <li><strong>Check in afterward.</strong> Notice whether your scrolling followed the intention you set.</li>
          </ol>
        </aside>
      </div>
    </>
  )
}
