import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { localAppUrl, normalizeAppUrl, productionAppUrl } from '../shared/rules'
import { initialState, stateKey, type ExtensionState, type WorkerMessage } from '../shared/state'
import { Popup } from './Popup'

it('saves the production preset and switches the workspace back to localhost', async () => {
  let state: ExtensionState = structuredClone(initialState)
  let notify: ((changes: Record<string, { newValue: ExtensionState }>, area: string) => void) | undefined
  const send = vi.fn(async (message: WorkerMessage) => {
    if (message.type !== 'settings') return
    const appUrl = normalizeAppUrl(message.settings.appUrl)!
    state = { ...state, settings: { ...message.settings, appUrl } }
    notify?.({ [stateKey]: { newValue: state } }, 'local')
    return { ok: true }
  })
  vi.stubGlobal('chrome', {
    storage: {
      local: { get: async () => ({ [stateKey]: state }) },
      onChanged: { addListener: (listener: typeof notify) => { notify = listener }, removeListener: vi.fn() },
    },
    runtime: { sendMessage: send },
  })

  const { unmount } = render(<Popup />)
  const user = userEvent.setup()
  try {
    const production = screen.getByRole('button', { name: 'Use production URL' })
    await waitFor(() => expect(production).toBeEnabled())
    await user.click(production)

    expect(productionAppUrl).toBe('https://joshuastanley0506.github.io/lens-and-loom/')
    expect(send).toHaveBeenLastCalledWith({ type: 'settings', settings: { ...initialState.settings, appUrl: productionAppUrl } })
    expect(screen.getByRole('link', { name: /open workspace/i })).toHaveAttribute('href', productionAppUrl)
    expect(screen.getByLabelText('App URL')).toHaveValue(productionAppUrl)

    await user.click(screen.getByRole('button', { name: 'Use localhost' }))
    expect(screen.getByRole('link', { name: /open workspace/i })).toHaveAttribute('href', localAppUrl + '/')
  } finally {
    unmount()
    vi.unstubAllGlobals()
  }
})
