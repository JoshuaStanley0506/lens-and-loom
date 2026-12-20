import { buildPrefillUrl, buildReflectionUrl, extendSession, isIntention, isTimeBox, minute, sessionPhase, shouldPause, trackedDomain } from '../shared/rules'
import { addPause, readState, stateKey, validateSettings, type ExtensionState, type WorkerMessage, type WorkerReply } from '../shared/state'

const alarmName = 'lens-and-loom-session'
const menuId = 'lens-and-loom-deconstruct'
let queue: Promise<unknown> = Promise.resolve()

// Serializing read/write actions keeps simultaneous tabs from starting or extending twice.
function enqueue<T>(action: () => Promise<T>): Promise<T> {
  const next = queue.then(action, action)
  queue = next.catch(() => undefined)
  return next
}

function save(state: ExtensionState) {
  return chrome.storage.local.set({ [stateKey]: state })
}

async function reconcileAlarm() {
  const state = await readState()
  const session = state.session
  const phase = sessionPhase(session, Date.now())
  if (session && phase === 'running') {
    const alarm = await chrome.alarms.get(alarmName)
    if (alarm?.scheduledTime !== session.endsAt) await chrome.alarms.create(alarmName, { when: session.endsAt })
  } else {
    if (session && !session.expired) await save({ ...state, session: { ...session, expired: true } })
    await chrome.alarms.clear(alarmName)
  }
}

function background(action: () => Promise<unknown>) {
  void enqueue(action).catch((error: unknown) => console.error('Lens & Loom background action failed.', error))
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    if (chrome.runtime.lastError) return
    chrome.contextMenus.create({
      // Chromium treats a single ampersand in a native menu label as a mnemonic.
      id: menuId, title: 'Deconstruct Claim in Lens && Loom', contexts: ['selection'],
      documentUrlPatterns: ['http://*/*', 'https://*/*'],
    }, () => {
      if (chrome.runtime.lastError) console.error(chrome.runtime.lastError.message)
    })
  })
})

chrome.runtime.onStartup.addListener(() => background(reconcileAlarm))
chrome.alarms.onAlarm.addListener(({ name }) => {
  if (name === alarmName) background(reconcileAlarm)
})
background(reconcileAlarm)

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== menuId || !info.selectionText) return
  const text = info.selectionText
  background(async () => {
    const { settings } = await readState()
    const url = buildPrefillUrl(settings.appUrl, text, info.frameUrl ?? info.pageUrl ?? tab?.url ?? '')
    if (url) await chrome.tabs.create({ url })
  })
})

async function handle(message: WorkerMessage, sender: chrome.runtime.MessageSender) {
  const state = await readState()
  if (message?.type === 'settings') {
    if (sender.url !== chrome.runtime.getURL('index.html')) throw new Error('Open the Lens & Loom popup to change settings.')
    const settings = validateSettings(message.settings)
    if (!settings) throw new Error('Enter an HTTPS or localhost companion URL and valid target domains.')
    await save({ ...state, settings })
    return
  }

  const tabId = sender.tab?.id
  const page = sender.url ?? ''
  if (tabId === undefined || sender.frameId !== 0 || !trackedDomain(page, state.settings.domains)) {
    throw new Error('This page is outside the enabled Lens & Loom domains.')
  }

  const now = Date.now()
  const phase = sessionPhase(state.session, now)
  switch (message?.type) {
    case 'start': {
      if (phase !== 'idle' || !shouldPause(page, state.settings)) return
      if (!isIntention(message.intention) || !isTimeBox(message.minutes)) throw new Error('Select an intention and a time box.')
      const session = {
        id: crypto.randomUUID(), intention: message.intention, minutes: message.minutes, startedAt: now,
        endsAt: now + message.minutes * minute, expired: false, extended: false,
      }
      await save(addPause({ ...state, session }, now))
      await reconcileAlarm()
      return
    }
    case 'pivot':
      if (!shouldPause(page, state.settings)) return
      await chrome.tabs.update(tabId, { url: state.settings.appUrl })
      if (phase === 'idle') await save(addPause(state, now))
      return
    case 'deconstruct': {
      if (phase !== 'running' || typeof message.text !== 'string') throw new Error('Start an intention before deconstructing the page.')
      const url = buildPrefillUrl(state.settings.appUrl, message.text, page)
      if (!url) throw new Error('Select a claim to send to the companion.')
      await chrome.tabs.create({ url })
      return
    }
    case 'extend': {
      const session = extendSession(state.session, now)
      if (!session) throw new Error('This session cannot be extended again.')
      await save({ ...state, session })
      await reconcileAlarm()
      return
    }
    case 'reflect':
      if (!state.session || phase !== 'expired') return
      await chrome.tabs.create({ url: buildReflectionUrl(state.settings.appUrl, state.session) })
      await save({ ...state, session: null })
      await chrome.alarms.clear(alarmName)
      // The user may have already closed the source tab while the new tab was opening.
      await chrome.tabs.remove(tabId).catch(() => undefined)
      return
    default:
      throw new Error('This Lens & Loom action is unavailable.')
  }
}

chrome.runtime.onMessage.addListener((message: WorkerMessage, sender, respond: (reply: WorkerReply) => void) => {
  if (sender.id !== chrome.runtime.id) return false
  void enqueue(() => handle(message, sender)).then(() => respond({ ok: true }), (error: unknown) => {
    respond({ ok: false, message: error instanceof Error ? error.message : 'This action could not be completed.' })
  })
  return true
})
