export const pairs = {
  about: { en: '/about/', zh: '/zh/about/', xDefault: 'en' },
  resume: { en: '/resume/', zh: '/zh/resume/', xDefault: 'en' },
} as const;

export type PairId = keyof typeof pairs;
