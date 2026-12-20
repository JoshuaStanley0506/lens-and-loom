import { describe, expect, it } from 'vitest'
import { decodeShareCard, encodeShareCard, excerpt, parseShareCard, readShareLink, shareLimits, shareUrl, type ShareCard } from './shareCodec'

const card: ShareCard = {
  version: 1,
  claim: '“Water + lemon?” 🍋 👩🏽‍🔬 café / a&b=2 #science % + <quote>',
  theme: 'Health',
  hooks: ['Absolutes', 'Missing source'],
  verification: 'どの研究がこの主張を検証しましたか？',
  steelman: 'قد تختلف النتائج حسب المجموعة.',
  curiosity: 'สังเกตอะไรได้บ้าง? ¿Qué datos hay?',
  pivot: 'steelman',
}

describe('shared card codec', () => {
  it('round-trips UTF-8, emojis and URL metacharacters in a subdirectory link', async () => {
    const encoded = await encodeShareCard(card)
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/)
    const url = new URL(shareUrl('https://example.test/workspace/?unused=123#vault', encoded))
    expect(url.pathname).toBe('/workspace/')
    expect(url.hash).toBe('')
    expect([...url.searchParams.keys()]).toEqual(['card'])
    await expect(readShareLink(url.search)).resolves.toEqual(card)
  })

  it('compresses long Unicode fields and truncates without splitting a grapheme', async () => {
    const family = '👨‍👩‍👧‍👦'
    const claim = excerpt(family.repeat(36), shareLimits.claim)
    expect(claim).toBe(family.repeat(22) + '…')
    const long = { ...card, claim, curiosity: '思'.repeat(240), steelman: 'ق'.repeat(240) }
    const encoded = await encodeShareCard(long)
    expect(encoded.length).toBeLessThan(JSON.stringify(long).length)
    await expect(decodeShareCard(encoded)).resolves.toEqual(long)
  })

  it('rejects corrupted, truncated, duplicate, or oversized parameters without throwing', async () => {
    const encoded = await encodeShareCard(card)
    const offset = Math.floor(encoded.length / 2)
    const tampered = encoded.slice(0, offset) + (encoded[offset] === 'A' ? 'B' : 'A') + encoded.slice(offset + 1)
    for (const value of [tampered, encoded.slice(0, -3), '', '!!', 'a'.repeat(6001)]) {
      await expect(decodeShareCard(value)).resolves.toBeNull()
    }
    await expect(readShareLink('?card=' + encoded + '&card=' + encoded)).resolves.toBeNull()
    await expect(readShareLink('?card=%E0%A4%A')).resolves.toBeNull()
  })

  it('rejects an otherwise valid snapshot above the decompressed byte limit', async () => {
    const gzip = new CompressionStream('gzip')
    const writer = gzip.writable.getWriter()
    const [compressed] = await Promise.all([
      new Response(gzip.readable).arrayBuffer(),
      writer.write(new TextEncoder().encode(' '.repeat(12_000) + JSON.stringify(card))).then(() => writer.close()),
    ])
    const encoded = btoa(Array.from(new Uint8Array(compressed), (byte) => String.fromCharCode(byte)).join(''))
      .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
    expect(encoded.length).toBeLessThan(6000)
    await expect(decodeShareCard(encoded)).resolves.toBeNull()
  })

  it('rejects unsupported schema versions, invalid hooks, and unusable pivots', async () => {
    expect(parseShareCard({ ...card, version: 2 })).toBeNull()
    expect(parseShareCard({ ...card, hooks: ['FOMO', 'FOMO'] })).toBeNull()
    expect(parseShareCard({ ...card, hooks: ['User supplied label'] })).toBeNull()
    expect(parseShareCard({ ...card, steelman: '' })).toBeNull()
    await expect(encodeShareCard({ ...card, claim: 'x'.repeat(161) })).rejects.toThrow(/oversized/)
  })
})
