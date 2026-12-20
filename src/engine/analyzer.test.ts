import { describe, expect, it } from 'vitest'
import { analyzePost } from './analyzer'
import { samples } from './samples'

describe('analyzePost', () => {
  it('identifies outrage, absolutes, insider claims, and urgency with matched evidence', () => {
    const result = analyzePost(samples[0].text)
    expect(result.hooks.map(({ kind, phrase }) => [kind, phrase])).toEqual([
      ['Outrage bait', 'furious'],
      ['Absolutes', 'always'],
      ['Urgency framing', 'before this gets taken down'],
      ['Insider framing', 'The secret they don\u2019t want you to know'],
    ])
    expect(result.hooks.every(({ explanation }) => explanation.length > 40)).toBe(true)
  })

  it('detects FOMO, anecdotal evidence, and quantitative framing independently', () => {
    const result = analyzePost(samples[2].text)
    expect(result.hooks.map(({ kind }) => kind)).toEqual(['FOMO', 'Absolutes', 'Urgency framing'])
    expect(result.verification.questions.join(' ')).toMatch(/unedited source.*baseline/i)
  })

  it('keeps neutral text neutral and does not match substrings', () => {
    const result = analyzePost('The train arrived at the small station on Tuesday.')
    expect(result.theme).toBe('General')
    expect(result.hooks).toEqual([])
    expect(result.verification.questions).toHaveLength(4)
    expect(analyzePost('There is nevermore poetry at home.').hooks).toEqual([])
  })

  it('finds main topics and multiword keywords with stable ties', () => {
    expect(samples.map(({ text }) => analyzePost(text).theme)).toEqual(['Health', 'Technology', 'Finance', 'Society'])
    expect(analyzePost('Housing policy and city council records.').keywords).toEqual(['housing policy', 'city council'])
    expect(analyzePost('AI and climate.').theme).toBe('Technology')
    expect(analyzePost('Oceans and emissions').theme).toBe('Environment')
  })

  it('produces complete and deterministic prompts and safe encoded search links', () => {
    const text = 'AI + SOFTWARE report proves something https://example.com'
    const result = analyzePost(text)
    expect(result).toEqual(analyzePost('  ' + text + '\n'))
    expect(result.steelman).toHaveLength(3)
    expect(result.curiosity.questions).toHaveLength(3)
    expect(result.curiosity.action).toMatch(/primary sources/)
    expect(result.verification.questions).toEqual(expect.arrayContaining([expect.stringMatching(/linked source/), expect.stringMatching(/original study or report/)]))
    expect(new URL(result.verification.links[0].href).searchParams.get('q')).toBe('ai software')
    expect(new URL(analyzePost('A&B: something?').verification.links[1].href).searchParams.get('search')).toBe('A B something')
  })
})
