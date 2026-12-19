export const locales = {
  en: { htmlLang: 'en', hreflang: 'en', ogLocale: 'en_US', urlPrefix: '', label: 'EN', name: 'Read in English' },
  zh: { htmlLang: 'zh-CN', hreflang: 'zh-CN', ogLocale: 'zh_CN', urlPrefix: '/zh', label: '中文', name: '阅读中文版' },
} as const;

export type Locale = keyof typeof locales;
