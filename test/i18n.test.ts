import { describe, expect, it } from 'vitest';
import { translate } from '../src/i18n';
import dictionary from '../src/i18n-en.json';
import russian from '../src/i18n-ru.json';
import siteEnglish from '../src/site/site-en.json';
import siteRussian from '../src/site/site-ru.json';

describe('Russian and English localization', () => {
  it('preserves the game title and translates English labels', () => {
    expect(translate('ru', 'РЖАВЫЙ СИГНАЛ')).toBe('РЖАВЫЙ СИГНАЛ');
    expect(translate('en', 'РЖАВЫЙ СИГНАЛ')).toBe('RUST SIGNAL');
    expect(translate('en', 'ПИСТОЛЕТ')).toBe('PISTOL');
  });
  it('interpolates values without altering game state or interpreting their contents', () => {
    expect(translate('ru', 'РЕКОРД: __RS0__', 123)).toBe('РЕКОРД: 123');
    expect(translate('en', 'РЕКОРД: __RS0__', 123)).toBe('BEST: 123');
    expect(translate('en', 'РЕКОРД: __RS0__', '__RS1__')).toBe('BEST: __RS1__');
    expect(translate('en', 'player-ignis')).toBe('player-ignis');
  });
  it('preserves placeholders in Russian editorial overrides', () => {
    for (const [source, target] of Object.entries(russian)) {
      expect(Object.hasOwn(dictionary, source), source).toBe(true);
      expect(target.trim(), source).not.toBe('');
      expect((target.match(/__RS\d+__/g) ?? []).sort(), source).toEqual((source.match(/__RS\d+__/g) ?? []).sort());
      expect(translate('ru', source), source).toBe(target);
    }
  });
  it('keeps the reviewed site catalogs complete and free of known literal-translation defects', () => {
    expect(Object.keys(siteEnglish).length).toBeGreaterThanOrEqual(1168);
    for (const [source, target] of Object.entries(siteEnglish)) {
      expect(target.trim(), source).not.toBe('');
      expect(target, source).not.toMatch(/[А-Яа-яЁё]/);
      expect(target, source).not.toMatch(/Marry (Spark|Thunder)|Mayaku-13|Null complex|NAVE SPIER|Northern Bastion”/i);
    }
    for (const [source, target] of Object.entries(siteRussian)) {
      expect(Object.hasOwn(siteEnglish, source), source).toBe(true);
      expect(target.trim(), source).not.toBe('');
    }
    expect(siteEnglish['Маяку-13']).toBe('Beacon-13');
    expect(siteEnglish['Табельное']).toBe('Service weapon');
    expect(translate('ru', '1 жизнь · очки ×2 · враги на 50% злее и крепче')).toBe('1 жизнь · очки ×2 · здоровье и урон врагов +50%');
  });
  it('provides nonempty English translations and preserves every interpolation placeholder', () => {
    expect(Object.keys(dictionary).length).toBeGreaterThan(400);
    for (const [source, target] of Object.entries(dictionary)) {
      expect(target.trim(), source).not.toBe('');
      expect(target, source).not.toMatch(/[А-Яа-яЁё]/);
      expect((target.match(/__RS\d+__/g) ?? []).sort(), source)
        .toEqual((source.match(/__RS\d+__/g) ?? []).sort());
    }
  });
});
