import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';

const dist = new URL('../dist/', import.meta.url);
const catalogs = Object.fromEntries(await Promise.all(['ru', 'en'].map(async locale => [locale, JSON.parse(await readFile(new URL(`../src/site/site-${locale}.json`, import.meta.url), 'utf8'))])));
const cyr = /[А-Яа-яЁё]/;
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const get = (s, locale) => {
  const catalog = catalogs[locale];
  if (!cyr.test(s)) return s;
  if (!Object.hasOwn(catalog, s)) {
    if (locale === 'ru') return s;
    throw new Error('Missing English translation: ' + s);
  }
  return catalog[s];
};
const tokens = /<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<!--[\s\S]*?-->|<(?:[^>"']|"[^"]*"|'[^']*')+>|[^<]+/gi;
const attrs = /(\b(?:title|alt|aria-label|placeholder|content|aria-description)=")([^"]*)"/gi;
function jsonLd(value, locale) {
  if (Array.isArray(value)) return value.map(v => jsonLd(v, locale));
  if (value !== null && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k,v]) => [k, k === 'inLanguage' ? locale : jsonLd(v, locale)]));
  return typeof value === 'string' ? get(value, locale) : value;
}
function localizedHtml(source, routes, locale) {
  return source.replace(tokens, part => {
    if (/^<script\b/i.test(part)) {
      if (!/type="application\/ld\+json"/i.test(part)) return part;
      return part.replace(/>([\s\S]*)<\/script\s*>$/i, (_, json) =>
        '>' + JSON.stringify(jsonLd(JSON.parse(json), locale)).replaceAll('<', '\\u003c') + '</script>');
    }
    if (/^<(?:style\b|!--)/i.test(part)) return part;
    if (part.startsWith('<')) return part
      .replace(/^<html lang="ru"/i, '<html lang="' + locale + '"')
      .replace(attrs, (match, prefix, value) => get(value, locale) !== value ? prefix + esc(get(value, locale)) + '"' : match)
      .replace(/\bhref="(\/[^"]*)"/g, (match, href) => {
        const path = href.split(/[?#]/, 1)[0];
        return locale === 'en' && routes.has(path) ? 'href="/en' + href + '"' : match;
      });
    if (!cyr.test(part)) return part;
    const original = part.trim();
    const translated = get(original, locale);
    return translated === original ? part : part.replace(original, () => esc(translated));
  });
}
function languageSwitch(source, route, locale) {
  const play = route === '/play/';
  const other = locale === 'ru' ? '/en' + route : route;
  const lang = locale === 'ru' ? 'en' : 'ru';
  const cls = play ? 'back-site rs-language-switch rs-game-language' : 'rs-language-switch';
  const control = '<a class="' + cls + '" data-rs-language="' + lang + '" href="' + other
    + '" lang="' + lang + '" hreflang="' + lang + '" aria-label="' + (locale === 'ru' ? 'Switch to English' : 'Switch to Russian') + '">' + (locale === 'ru' ? 'EN' : 'RU') + '</a>';
  const links = '<link rel="alternate" hreflang="ru" href="' + route + '"><link rel="alternate" hreflang="en" href="/en' + route + '">';
  source = source.replace('</head>', links + '<script src="/language.js" defer></script></head>');
  if (play) {
    source = source.replace('</style>', '.rs-game-language{right:max(114px,calc(env(safe-area-inset-right) + 104px));min-width:42px}@media(pointer:coarse){.rs-game-language{min-height:44px}}</style>');
    return source.replace(/(<a\b[^>]*class="back-site"[^>]*>[\s\S]*?<\/a>)/, '$1' + control);
  }
  return source.replace(/(<div class="wrap top-inner">[\s\S]*?)(<\/div><\/header>)/, '$1' + control + '$2');
}
async function walk(dir, base='') {
  const pages = [];
  for (const entry of await readdir(new URL(dir, dist), { withFileTypes: true })) {
    if (entry.name === 'en') continue;
    const rel = base + entry.name;
    if (entry.isDirectory()) pages.push(...await walk(dir + entry.name + '/', rel + '/'));
    else if (entry.name === 'index.html') pages.push(rel);
  }
  return pages;
}
const pages = await walk('./');
const routes = new Set(pages.map(p => '/' + p.slice(0, -'index.html'.length)));
for (const page of pages) {
  const url = new URL(page, dist);
  const source = await readFile(url, 'utf8');
  const route = '/' + page.slice(0, -'index.html'.length);
  const en = languageSwitch(localizedHtml(source, routes, 'en'), route, 'en');
  const ru = languageSwitch(localizedHtml(source, routes, 'ru'), route, 'ru');
  if (!en.includes('data-rs-language="ru"') || !ru.includes('data-rs-language="en"'))
    throw new Error('Language switch could not be inserted: ' + page);
  if (cyr.test(en)) throw new Error('Untranslated Cyrillic content in English page: ' + page + ' (' + en.match(cyr)?.[0] + ')');
  const enUrl = new URL('en/' + page, dist);
  await mkdir(new URL('.', enUrl), { recursive: true });
  await writeFile(enUrl, en);
  await writeFile(url, ru);
}
console.log('Localized ' + pages.length + ' routes in Russian and English.');
