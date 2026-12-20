export const themes = ['Health', 'Technology', 'Finance', 'Society', 'Environment', 'General'] as const
export type Theme = typeof themes[number]

const prompts: Record<Theme, { questions: [string, string, string]; action: string }> = {
  Health: {
    questions: [
      'How did researchers measure the health outcome, and over what time period?',
      'Which groups were included in the study, and who was left out?',
      'How does an independent review describe the same finding?',
    ],
    action: 'Find a study abstract and write three bullets covering who was studied, what was measured, and one limitation.',
  },
  Technology: {
    questions: [
      'How does the original report define and measure the change?',
      'Where does the effect differ by industry, location, or role?',
      'What evidence would distinguish a short-term shift from a lasting change?',
    ],
    action: 'Compare two primary sources and write down one point of agreement and one difference in how they measured it.',
  },
  Finance: {
    questions: [
      'Where did the numbers come from, and which dates do they cover?',
      'How might fees, a different time horizon, or losses change the story?',
      'Who has a financial interest in spreading the claim?',
    ],
    action: 'Find an original filing or dataset and write down the date, the metric being cited, and one risk the post leaves out.',
  },
  Society: {
    questions: [
      'How do people directly affected by the issue describe it?',
      'What does the full record show before and after the quoted moment?',
      'What evidence would show whether this example represents a wider pattern?',
    ],
    action: 'Find the original public record and one firsthand account. Write a sentence explaining where their perspectives differ.',
  },
  Environment: {
    questions: [
      'What period, region, and baseline does the source use?',
      'How does the source distinguish a local event from a wider trend?',
      'How do independent datasets account for uncertainty?',
    ],
    action: 'Find two original charts about the topic and note their date ranges, one shared trend, and one difference.',
  },
  General: {
    questions: [
      'What is the earliest source you can find for this claim?',
      'Which words in the claim need a more precise definition?',
      'What would you expect to observe if the claim were wrong?',
    ],
    action: 'Trace one detail to its original source and write a sentence on what that source actually supports.',
  },
}

export function generateCuriosity(theme: Theme, keywords: string[]) {
  return {
    topic: keywords.length ? keywords.slice(0, 3).join(' · ') : theme,
    ...prompts[theme],
  }
}
