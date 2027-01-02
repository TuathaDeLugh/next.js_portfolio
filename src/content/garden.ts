/** What the page about the garden says, and what has been planted in it. Its words are only here. They aren't on the admin page. */

export const GITHUB = {
  own: { account: 'TuathaDeLugh', url: 'https://github.com/TuathaDeLugh' },
  labs: { account: 'sailorlabs-in', url: 'https://github.com/sailorlabs-in' },
} as const;

export const GARDEN = {
  path: '/garden',
  name: 'Garden',
  /** What the link to it says, at the end of the page before. */
  says: 'What my commits have planted here',
  description: 'Every public commit to my projects on GitHub adds a plant to this forest, and visitors can plant a flower with a note.',
  commits: {
    title: 'It grows when I work',
    says: 'Every public commit to my projects on GitHub adds a plant to the forest floor.',
    own: 'for my own work, on',
    labs: 'for SailorLabs, on',
    fern: 'Each one is a fern.',
    lips: 'Each one is a hot lips flower, and every hundred small ones grow into a bigger one.',
  },
  visitors: { path: '/garden/plant', title: 'Plant a flower', description: 'Plant a flower with a short note, and read the notes of others.', says: 'Leave a short note with it. I read each one before it’s planted.', list: 'Planted so far', back: 'Back to the garden' },
} as const;

/** The flowers a visitor can choose from. */
export const FLOWERS = { heliconia: 'Heliconia', hotlips: 'Hot lips', orchid: 'Orchid' } as const;
export type FlowerKind = keyof typeof FLOWERS;
export const isFlower = (kind: unknown): kind is FlowerKind => typeof kind === 'string' && Object.hasOwn(FLOWERS, kind);

/** So many small hot lips make one of medium size, or there would be nothing else on the floor. */
export const BUNCH = 100;
export const bunched = (commits: number) => ({ medium: Math.floor(commits / BUNCH), small: commits % BUNCH });

/** What the forest needs to know. No names or notes, which only the page itself shows. */
export interface Growth {
  /** Commits. There's a fern for each one in my own account, and hot lips for the ones in SailorLabs, `bunched`. */
  own: number;
  labs: number;
  flowers: { id: string; kind: FlowerKind }[];
}
export let GROWTH: Growth = { own: 0, labs: 0, flowers: [] };
export function grew(growth: Growth) {
  GROWTH = growth;
}
