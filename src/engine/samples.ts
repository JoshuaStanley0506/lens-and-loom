export const platforms = ['YouTube', 'Instagram', 'X', 'Reddit', 'News', 'Other'] as const
export type Platform = typeof platforms[number]

export const samples = [
  {
    label: 'Viral health hack', category: 'Health', platform: 'Instagram',
    text: 'The secret they don’t want you to know: drinking lemon water every morning always fixes bloating and resets your metabolism. Doctors are furious. A study proved it, so try it before this gets taken down.',
  },
  {
    label: 'Outrage-bait tech claim', category: 'Technology', platform: 'YouTube',
    text: 'AI is replacing everyone in tech. It’s outrageous that companies are hiding the truth about job cuts. A leaked report proves software engineers are next. Share this before it’s deleted.',
  },
  {
    label: 'Financial FOMO thread', category: 'Finance', platform: 'X',
    text: 'Everyone is buying this stock. The return is guaranteed to double by summer. My screenshot proves it. Buy now before you miss out.',
  },
  {
    label: 'Polarized social claim', category: 'Society', platform: 'Reddit',
    text: 'People who support the city’s new housing policy never care about their neighbors. It’s a disgrace. Just watch this clip from the city council meeting and you’ll see what everyone really thinks.',
  },
] as const
