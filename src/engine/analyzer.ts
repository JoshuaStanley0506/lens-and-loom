import { generateCuriosity, type Theme } from './curiosityPrompts'

const hookRules = [
  { kind: 'Outrage bait', pattern: /\b(?:furious|outrageous|disgrace|disgusting|betrayal|enraged|hiding the truth)\b/i, explanation: 'Anger can prompt quick replies and shares. Feeds that prioritize engagement may surface those reactions more often.' },
  { kind: 'FOMO', pattern: /\b(?:miss out|last chance|everyone is (?:buying|doing it)|once-in-a-lifetime|you[’']ll regret)\b/i, explanation: 'Fear of missing out can make people click or share before they check the details. Those interactions can help a post travel.' },
  { kind: 'Absolutes', pattern: /\b(?:always|never|everyone|nobody|guaranteed|100% certain|without exception)\b/i, explanation: 'Sweeping language makes a claim easy to repeat and argue about. Each reply or share can increase its visibility.' },
  { kind: 'Urgency framing', pattern: /\b(?:act now|buy now|right now|time is running out|before (?:it[’']s deleted|this gets taken down|you miss out)|share this before|today only)\b/i, explanation: 'A deadline can rush readers into sharing. Early engagement can help a post reach more feeds before people have time to verify it.' },
  { kind: 'Insider framing', pattern: /\b(?:the secret (?:they|doctors) (?:don[’']t|do not) want you to know|what they (?:don[’']t|do not) want you to know|they[’']re hiding)\b/i, explanation: 'Promises of hidden knowledge can spark clicks and shares. Platforms may amplify that activity even when the claim goes unverified.' },
] as const

const termsByTheme = {
  Health: ['lemon water', 'metabolism', 'bloating', 'doctors', 'health', 'vaccine', 'fitness', 'nutrition', 'medicine', 'diet', 'sleep', 'symptoms', 'treatment', 'mental health'],
  Technology: ['ai', 'software', 'engineers', 'tech', 'algorithm', 'automation', 'chatbot', 'smartphone', 'social media', 'job cuts', 'robotics', 'internet', 'data privacy'],
  Finance: ['stock', 'crypto', 'bitcoin', 'returns', 'investment', 'interest rates', 'markets', 'trading', 'dividend', 'inflation', 'money', 'earnings'],
  Society: ['housing policy', 'city council', 'neighbors', 'election', 'government', 'schools', 'voters', 'community', 'public policy', 'protest', 'immigration', 'housing'],
  Environment: ['climate change', 'emissions', 'renewable energy', 'pollution', 'wildfire', 'carbon', 'biodiversity', 'temperature', 'recycling', 'climate', 'ocean'],
} satisfies Record<Exclude<Theme, 'General'>, string[]>

const topicChecks: Record<Theme, string> = {
  Health: 'What is the sample size, and does the study measure the outcome claimed here?',
  Technology: 'Which product, industry, or time period does the source actually cover?',
  Finance: 'What time period, fees, and downside risks are missing from the numbers?',
  Society: 'Can you find the full record and accounts from people directly affected?',
  Environment: 'Which baseline, region, and time frame does the comparison use?',
  General: 'What is the original source, and does it support the exact wording?',
}

const evidenceRules = [
  { pattern: /\b(?:a study|studies show|research (?:shows|proves)|experts say|report proves|leaked report)\b/i, question: 'Can you find the named authors, publication date, and original study or report?' },
  { pattern: /\b(?:screenshot|clip|my friend|i tried|anecdote)\b/i, question: 'Can you find the unedited source and check whether this example represents a wider pattern?' },
  { pattern: /\b(?:\d+(?:\.\d+)?\s*%|double|triple|\d+\s+times)\b|\d\s*%/i, question: 'What is the baseline for the number, and how was it measured?' },
]

function classify(post: string): { theme: Theme; keywords: string[] } {
  let best: { theme: Theme; keywords: string[] } = { theme: 'General', keywords: [] }
  for (const [theme, terms] of Object.entries(termsByTheme) as [Exclude<Theme, 'General'>, string[]][]) {
    const keywords = terms.filter((term) => new RegExp('\\b' + term + '\\b', 'i').test(post))
      .filter((term, _, matched) => !matched.some((other) => other !== term && other.includes(term)))
    if (keywords.length > best.keywords.length) best = { theme, keywords }
  }
  return best
}

export function analyzePost(text: string) {
  const post = text.trim().replace(/\s+/g, ' ')
  const { theme, keywords } = classify(post)
  const hooks = hookRules.flatMap(({ kind, pattern, explanation }) => {
    const match = post.match(pattern)
    return match ? [{ kind, phrase: match[0], explanation }] : []
  })
  const hasLink = /(?:https?:\/\/|www\.)\S+/i.test(post)
  const questions = [
    ...evidenceRules.filter(({ pattern }) => pattern.test(post)).map(({ question }) => question),
    hasLink
      ? 'Does the linked source support this exact claim when read in context?'
      : 'Can you trace this post to a primary source such as an original dataset, interview, or publication?',
    topicChecks[theme],
    'Who published or funded the claim, and who might benefit from it spreading?',
    'What specific evidence would make you revise your view?',
  ]
  const query = keywords.join(' ') || post.replace(/[^\p{L}\p{N}\s’-]/gu, ' ').trim().split(/\s+/).slice(0, 9).join(' ')
  return {
    theme,
    keywords,
    hooks,
    verification: {
      hasSourceLink: hasLink,
      questions,
      links: [
        { label: 'Google Scholar', href: 'https://scholar.google.com/scholar?q=' + encodeURIComponent(query) },
        { label: 'Wikipedia', href: 'https://en.wikipedia.org/w/index.php?search=' + encodeURIComponent(query) },
        { label: 'Reuters fact checks', href: 'https://www.google.com/search?q=' + encodeURIComponent('site:reuters.com/fact-check/ ' + query) },
      ],
    },
    steelman: [
      { label: 'A reasonable person might disagree because…', placeholder: 'Name the strongest reason for a different interpretation.' },
      { label: 'Their strongest evidence would be…', placeholder: 'Describe an observation or a source they could point to.' },
      { label: 'I would change my mind if…', placeholder: 'Name a concrete finding that would shift your view.' },
    ],
    curiosity: generateCuriosity(theme, keywords),
  }
}

export type Analysis = ReturnType<typeof analyzePost>
