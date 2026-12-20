import { intentions, sessionPhase, shouldPause, timeBoxes, trackedDomain, type Intention, type TimeBox } from '../shared/rules'
import { initialState, readState, sendMessage, stateKey, type ExtensionState, type WorkerMessage } from '../shared/state'
import styles from './overlay.css?raw'

type Mode = 'off' | 'pause' | 'running' | 'expired'

const host = document.createElement('lens-and-loom-interceptor')
const shadow = host.attachShadow({ mode: 'closed' })
const sheet = new CSSStyleSheet()
sheet.replaceSync(styles)
shadow.adoptedStyleSheets = [sheet]
const surface = document.createElement('div')
shadow.append(surface)

let state: ExtensionState = initialState
let loaded = false
let receivedChange = false
let mode: Mode = 'off'
let renderedSession = ''
let breathElapsed = 0
let lastBreathTick = performance.now()
let pageNotice = ''
let waiting = false
let returnFocus: HTMLElement | null = null

function controls() {
  return {
    notice: surface.querySelector<HTMLElement>('[role="status"]'),
    timer: surface.querySelector<HTMLElement>('[role="timer"]'),
    unlock: surface.querySelector<HTMLButtonElement>('[data-unlock]'),
    arc: surface.querySelector<SVGElement>('[data-arc]'),
    breath: surface.querySelector<HTMLElement>('[role="progressbar"]'),
  }
}

let live = controls()

function updateControls() {
  if (live.notice && live.notice.textContent !== pageNotice) live.notice.textContent = pageNotice
  if (live.unlock) live.unlock.disabled = waiting || breathElapsed < 5000
  if (live.arc) live.arc.setAttribute('stroke-dashoffset', String(Math.max(0, 100 - breathElapsed / 50)))
  live.breath?.setAttribute('aria-valuenow', String(Math.min(5, Math.floor(breathElapsed / 1000))))
  if (live.timer && state.session) {
    const seconds = Math.max(0, Math.ceil((state.session.endsAt - Date.now()) / 1000))
    const label = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + ' left'
    if (live.timer.textContent !== label) live.timer.textContent = label
  }
}

async function act(message: WorkerMessage, trigger?: HTMLButtonElement) {
  if (waiting) return
  waiting = true
  if (trigger) trigger.disabled = true
  pageNotice = ''
  updateControls()
  try {
    await sendMessage(message)
  } catch (error) {
    pageNotice = error instanceof Error ? error.message : 'Lens & Loom could not complete this action.'
  } finally {
    waiting = false
    if (trigger?.isConnected) trigger.disabled = false
    updateControls()
  }
}

function textElement<K extends keyof HTMLElementTagNameMap>(tag: K, text: string, className = '') {
  const node = document.createElement(tag)
  node.textContent = text
  if (className) node.className = className
  return node
}

function statusElement() {
  const status = textElement('p', '', 'status')
  status.setAttribute('role', 'status')
  return status
}

function button(text: string, className = '', message?: WorkerMessage) {
  const element = textElement('button', text, className)
  element.type = 'button'
  if (message) element.addEventListener('click', () => void act(message, element))
  return element
}

function choice(name: string, value: string, label: string, required = false, checked = false) {
  const row = document.createElement('label')
  row.className = 'choice'
  const radio = document.createElement('input')
  radio.type = 'radio'
  radio.name = name
  radio.value = value
  radio.required = required
  radio.checked = checked
  row.append(radio, label)
  return row
}

function breathingRing() {
  const breath = textElement('div', '', 'breath')
  for (const [name, value] of Object.entries({
    role: 'progressbar', 'aria-label': 'Breathing pause', 'aria-valuemin': '0', 'aria-valuemax': '5', 'aria-valuenow': '0',
  })) breath.setAttribute(name, value)

  const ns = 'http://www.w3.org/2000/svg'
  const ring = document.createElementNS(ns, 'svg')
  ring.setAttribute('width', '64')
  ring.setAttribute('height', '64')
  ring.setAttribute('viewBox', '0 0 64 64')
  ring.setAttribute('aria-hidden', 'true')
  for (const style of ['track', 'arc']) {
    const circle = document.createElementNS(ns, 'circle')
    circle.setAttribute('class', style)
    circle.setAttribute('cx', '32')
    circle.setAttribute('cy', '32')
    circle.setAttribute('r', '27')
    if (style === 'arc') {
      circle.setAttribute('data-arc', '')
      circle.setAttribute('pathLength', '100')
      circle.setAttribute('stroke-dasharray', '100')
      circle.setAttribute('stroke-dashoffset', '100')
    }
    ring.append(circle)
  }
  breath.append(ring, textElement('span', '5s'))
  return breath
}

function show(next: Mode, extended: boolean) {
  surface.querySelector('dialog')?.close()
  surface.replaceChildren()
  mode = next

  if (next === 'pause' || next === 'expired') {
    const modal = document.createElement('dialog')
    modal.setAttribute('aria-labelledby', 'loom-heading')
    modal.setAttribute('aria-describedby', 'loom-copy')
    const frame = textElement('div', '', 'frame')
    const heading = textElement('h1', next === 'pause' ? 'Take a breath.' : 'Time’s up. How are you feeling?')
    heading.id = 'loom-heading'
    heading.tabIndex = -1
    const description = textElement('p', next === 'pause'
      ? 'Give yourself five seconds before opening the feed.'
      : 'Take a moment to notice where your attention went.')
    description.id = 'loom-copy'
    frame.append(next === 'pause' ? breathingRing() : textElement('p', 'Mindful session', 'eyebrow'), heading, description)

    if (next === 'pause') {
      breathElapsed = 0
      lastBreathTick = performance.now()
      const form = document.createElement('form')
      const reasons = document.createElement('fieldset')
      reasons.append(textElement('legend', 'Why am I here?'))
      for (const [key, label] of Object.entries(intentions)) reasons.append(choice('intention', key, label, true))
      const times = textElement('fieldset', '', 'times')
      times.append(textElement('legend', 'Time box'))
      for (const minutes of timeBoxes) times.append(choice('minutes', String(minutes), minutes + 'm', false, minutes === 5))
      const unlock = button('Start mindful session', 'primary')
      unlock.type = 'submit'
      unlock.dataset.unlock = ''
      unlock.disabled = true
      form.append(reasons, times, unlock, button('Skip the feed → Open Curiosity Workspace', 'secondary', { type: 'pivot' }))
      form.addEventListener('submit', (event) => {
        event.preventDefault()
        if (breathElapsed < 5000) return
        const values = new FormData(form)
        void act({ type: 'start', intention: values.get('intention') as Intention, minutes: Number(values.get('minutes')) as TimeBox })
      })
      frame.append(form)
    } else {
      const actions = textElement('div', '', 'actions')
      actions.append(button('Close Tab & Log Reflection in Web App', 'primary', { type: 'reflect' }))
      if (!extended) actions.append(button('Extend 5 mins once', 'secondary', { type: 'extend' }))
      frame.append(actions)
    }

    frame.append(statusElement())
    modal.append(frame)
    surface.append(modal)
    if (!returnFocus && document.activeElement instanceof HTMLElement && document.activeElement !== host) {
      returnFocus = document.activeElement
    }
    modal.addEventListener('cancel', (event) => event.preventDefault())
    modal.showModal()
    heading.focus()
  } else {
    if (next === 'running') {
      const pill = textElement('aside', '', 'pill')
      pill.setAttribute('aria-label', 'Lens & Loom session')
      const timer = textElement('span', '')
      timer.setAttribute('role', 'timer')
      timer.setAttribute('aria-label', 'Time remaining')
      const deconstruct = button('Deconstruct Page')
      let selection = ''
      deconstruct.addEventListener('pointerdown', () => { selection = window.getSelection()?.toString().trim() ?? '' })
      deconstruct.addEventListener('click', () => {
        const claim = selection || window.getSelection()?.toString().trim()
          || [document.title, document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content].filter(Boolean).join('\n\n')
        selection = ''
        void act({ type: 'deconstruct', text: claim }, deconstruct)
      })
      pill.append(textElement('span', 'Lens & Loom'), timer, deconstruct, statusElement())
      surface.append(pill)
    }
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true })
    returnFocus = null
  }
  live = controls()
}

function refresh() {
  if (!loaded) return
  const { settings, session } = state
  const phase = sessionPhase(session, Date.now())
  const tracked = trackedDomain(location.href, settings.domains)
  const pauseHere = shouldPause(location.href, settings)
  const next = tracked && phase === 'running' ? 'running' : pauseHere ? (phase === 'expired' ? 'expired' : 'pause') : 'off'
  const mount = next !== 'off' && !host.isConnected
  if (mount) {
    if (!document.documentElement) return
    document.documentElement.append(host)
  }
  const sessionKey = session ? session.id + ':' + session.extended : ''
  if (mount || mode !== next || sessionKey !== renderedSession) {
    pageNotice = ''
    renderedSession = sessionKey
    show(next, !!session?.extended)
  }
  const now = performance.now()
  if (mode === 'pause' && document.visibilityState === 'visible') {
    breathElapsed = Math.min(5000, breathElapsed + Math.max(0, now - lastBreathTick))
  }
  lastBreathTick = now
  updateControls()
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[stateKey]) return
  receivedChange = true
  loaded = true
  state = changes[stateKey].newValue as ExtensionState | undefined ?? initialState
  refresh()
})
void readState().then((stored) => {
  if (!receivedChange) state = stored
  loaded = true
  refresh()
}).catch(() => undefined)

const ticker = window.setInterval(() => {
  if (!chrome.runtime?.id) {
    host.remove()
    window.clearInterval(ticker)
    return
  }
  refresh()
}, 250)
window.addEventListener('pageshow', refresh)
document.addEventListener('visibilitychange', () => {
  lastBreathTick = performance.now()
  refresh()
})
