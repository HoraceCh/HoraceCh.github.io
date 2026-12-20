import { locales, type Locale } from './locales.ts';
import { pairs, type PairId } from './pairs.ts';

export function pairAt(pathname: string) {
  const path = pathname.endsWith('/') ? pathname : pathname + '/';
  for (const id of Object.keys(pairs) as PairId[]) {
    const pair = pairs[id];
    for (const locale of ['en', 'zh'] as const) {
      if (path === pair[locale]) return { id, locale, pair } as const;
    }
  }
  return undefined;
}

export function alternateLinks(id: PairId, site: URL) {
  const pair = pairs[id];
  return [
    { hreflang: locales.en.hreflang, href: new URL(pair.en, site).href },
    { hreflang: locales.zh.hreflang, href: new URL(pair.zh, site).href },
    { hreflang: 'x-default', href: new URL(pair[pair.xDefault], site).href },
  ];
}

export function otherLocale(locale: Locale): Locale {
  return locale === 'en' ? 'zh' : 'en';
}
