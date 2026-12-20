import { afterEach, expect, it, vi } from 'vitest'
import { minute, readReflection } from '../shared/rules'
import { initialState, stateKey, type ExtensionState, type WorkerMessage, type WorkerReply } from '../shared/state'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('shares one clock across tabs, handles its alarm, and closes the reflecting tab after opening the companion', async () => {
  const now = vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 0, 1, 10))
  let state: ExtensionState = structuredClone(initialState)
  let messageListener: ((message: WorkerMessage, sender: chrome.runtime.MessageSender, reply: (response: WorkerReply) => void) => void) | undefined
  let alarmListener: ((alarm: Pick<chrome.alarms.Alarm, 'name'>) => void) | undefined
  const createTab = vi.fn(async (_options: { url: string }) => ({}))
  const closeTab = vi.fn(async (_id: number) => {})
  const createAlarm = vi.fn(async (_name: string, _when: { when: number }) => {})
  vi.stubGlobal('chrome', {
    storage: { local: {
      get: async () => ({ [stateKey]: state }),
      set: async (next: Record<string, ExtensionState>) => { state = next[stateKey] },
    } },
    runtime: {
      id: 'lens-test', onInstalled: { addListener: vi.fn() }, onStartup: { addListener: vi.fn() },
      onMessage: { addListener: (listener: typeof messageListener) => { messageListener = listener } },
    },
    contextMenus: { onClicked: { addListener: vi.fn() } },
    alarms: {
      clear: vi.fn(async () => true), get: vi.fn(async () => undefined), create: createAlarm,
      onAlarm: { addListener: (listener: typeof alarmListener) => { alarmListener = listener } },
    },
    tabs: { create: createTab, remove: closeTab },
  })
  await import('./serviceWorker')

  const send = (message: WorkerMessage, tabId = 1) => new Promise<WorkerReply>((resolve, reject) => {
    const sender = { id: 'lens-test', frameId: 0, url: 'https://www.reddit.com/', tab: { id: tabId } as chrome.tabs.Tab }
    if (!messageListener) { reject(new Error('Missing message listener')); return }
    messageListener(message, sender, resolve)
  })

  await Promise.all([
    send({ type: 'start', minutes: 5, intention: 'learn' }),
    send({ type: 'start', minutes: 10, intention: 'messages' }, 2),
  ])
  expect(state.pauses.count).toBe(1)
  expect(state.session).toMatchObject({ minutes: 5, intention: 'learn', endsAt: Date.now() + 5 * minute })
  expect(createAlarm).toHaveBeenLastCalledWith('lens-and-loom-session', { when: state.session?.endsAt })

  await expect(send({ type: 'deconstruct', text: 'A claim + evidence?' }, 2)).resolves.toEqual({ ok: true })
  expect(new URL(createTab.mock.calls[0][0].url).searchParams.get('prefill')).toBe('A claim + evidence?')

  now.mockReturnValue(state.session!.endsAt)
  alarmListener?.({ name: 'lens-and-loom-session' })
  await expect(send({ type: 'deconstruct', text: 'a late click' })).resolves.toMatchObject({ ok: false })
  expect(state.session?.expired).toBe(true)
  await expect(send({ type: 'extend' }, 2)).resolves.toEqual({ ok: true })
  expect(state.session).toMatchObject({ extended: true, expired: false, endsAt: Date.now() + 5 * minute })

  now.mockReturnValue(state.session!.endsAt)
  await expect(send({ type: 'extend' })).resolves.toMatchObject({ ok: false })
  await expect(send({ type: 'reflect' }, 2)).resolves.toEqual({ ok: true })
  expect(readReflection(new URL(createTab.mock.calls[1][0].url).search)).toMatchObject({ intention: 'learn', endsAt: Date.now() })
  expect(createTab.mock.invocationCallOrder[1]).toBeLessThan(closeTab.mock.invocationCallOrder[0])
  expect(closeTab).toHaveBeenCalledWith(2)
  expect(state.session).toBeNull()
})
