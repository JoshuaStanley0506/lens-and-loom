import { themes, type Theme } from '../engine/curiosityPrompts'

export const shareHooks = ['Outrage bait', 'FOMO', 'Absolutes', 'Urgency framing', 'Insider framing', 'Missing source'] as const
export type ShareHook = typeof shareHooks[number]

export const hookLabels: Record<ShareHook, string> = {
  'Outrage bait': 'Outrage framing',
  FOMO: 'FOMO',
  Absolutes: 'Absolutist language',
  'Urgency framing': 'Urgency framing',
  'Insider framing': 'Insider framing',
  'Missing source': 'Missing source',
}

export const shareLimits = { claim: 160, verification: 240, steelman: 240, curiosity: 240 } as const

export type ShareCard = {
  version: 1
  claim: string
  theme: Theme
  hooks: ShareHook[]
  verification: string
  steelman: string
  curiosity: string
  pivot: 'curiosity' | 'steelman'
}

const maxEncodedLength = 6000
const maxDecodedBytes = 8192
const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

export function excerpt(value: string, limit: number): string {
  const text = value.trim().replace(/\s+/gu, ' ')
  if (Array.from(text).length <= limit) return text
  let result = ''
  let length = 0
  const segments = graphemes?.segment(text) ?? Array.from(text, (segment) => ({ segment }))
  for (const { segment } of segments) {
    const size = Array.from(segment).length
    if (length + size >= limit) break
    result += segment
    length += size
  }
  // Prefer a nearby word boundary. Long URLs and scripts without spaces still fit.
  const boundary = result.lastIndexOf(' ')
  if (boundary >= result.length * 0.83) result = result.slice(0, boundary)
  return result.trimEnd() + '…'
}

const within = (value: unknown, limit: number, allowEmpty = false): value is string =>
  typeof value === 'string' && value.length <= limit * 2 && (allowEmpty || value.trim().length > 0)
    && Array.from(value).length <= limit

export function parseShareCard(value: unknown): ShareCard | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const { version, claim, theme, hooks, verification, steelman, curiosity, pivot } = value as Record<string, unknown>
  const validTheme = themes.find((candidate) => candidate === theme)
  if (
    version !== 1 || !validTheme || !within(claim, shareLimits.claim)
    || !Array.isArray(hooks) || hooks.length > shareHooks.length || new Set(hooks).size !== hooks.length
    || !within(verification, shareLimits.verification) || !within(steelman, shareLimits.steelman, true)
    || !within(curiosity, shareLimits.curiosity)
    || (pivot !== 'curiosity' && (pivot !== 'steelman' || !steelman.trim()))
  ) return null
  const validHooks = hooks.flatMap((hook: unknown) => shareHooks.filter((candidate) => candidate === hook))
  if (validHooks.length !== hooks.length) return null
  return { version, claim, theme: validTheme, hooks: validHooks, verification, steelman, curiosity, pivot }
}

function toBase64Url(bytes: Uint8Array): string {
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

export async function encodeShareCard(card: ShareCard): Promise<string> {
  const snapshot = parseShareCard(card)
  if (!snapshot) throw new Error('The card contains an invalid or oversized field.')
  const gzip = new CompressionStream('gzip')
  const writer = gzip.writable.getWriter()
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot))
  const [compressed] = await Promise.all([
    new Response(gzip.readable).arrayBuffer(),
    writer.write(bytes).then(() => writer.close()),
  ])
  const encoded = toBase64Url(new Uint8Array(compressed))
  if (encoded.length > maxEncodedLength) throw new Error('The card is too long to share.')
  return encoded
}

export async function decodeShareCard(encoded: string): Promise<ShareCard | null> {
  if (!encoded || encoded.length > maxEncodedLength || !/^[A-Za-z0-9_-]+$/.test(encoded)) return null
  try {
    const binary = atob(encoded.replaceAll('-', '+').replaceAll('_', '/'))
    const compressed = Uint8Array.from(binary, (byte) => byte.charCodeAt(0))
    if (toBase64Url(compressed) !== encoded) return null
    const gzip = new DecompressionStream('gzip')
    const input = new ReadableStream<BufferSource>({ start(controller) {
      controller.enqueue(compressed)
      controller.close()
    } })
    const reader = input.pipeThrough(gzip).getReader()
    const bytes = new Uint8Array(maxDecodedBytes)
    let length = 0
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      if (length + value.length > bytes.length) {
        await reader.cancel()
        return null
      }
      bytes.set(value, length)
      length += value.length
    }
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length))
    return parseShareCard(JSON.parse(json))
  } catch {
    return null
  }
}

export function shareUrl(base: string, encoded: string): string {
  const url = new URL(base)
  url.hash = ''
  url.search = ''
  url.searchParams.set('card', encoded)
  return url.toString()
}

export async function readShareLink(search: string): Promise<ShareCard | null> {
  const values = new URLSearchParams(search).getAll('card')
  return values.length === 1 ? decodeShareCard(values[0]) : null
}
