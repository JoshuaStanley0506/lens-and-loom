import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Node's own localStorage shadows jsdom's Storage in Vitest 3 on newer Node releases.
const browser = (globalThis as typeof globalThis & { jsdom: { window: Window } }).jsdom.window
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: browser.localStorage })

afterEach(cleanup)
