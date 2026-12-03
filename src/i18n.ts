import english from './i18n-en.json';
import russian from './i18n-ru.json';

export type Locale = 'ru' | 'en';
const catalogs: Record<Locale, Readonly<Record<string, string>>> = { en: english, ru: russian };

/** The URL-selected document language is fixed for the lifetime of the game scene. */
export function getLocale(): Locale {
  return typeof document !== 'undefined' && document.documentElement?.lang === 'en' ? 'en' : 'ru';
}

/** Keep identifiers and game state independent of translated display text. */
export function translate(locale: Locale, source: string, ...values: unknown[]): string {
  const catalog = catalogs[locale];
  const pattern = Object.hasOwn(catalog, source) ? catalog[source] : source;
  return pattern.replace(/__RS(\d+)__/g, (match, index: string) =>
    Number(index) < values.length ? String(values[Number(index)]) : match);
}

export function tr(source: string, ...values: unknown[]): string {
  return translate(getLocale(), source, ...values);
}
