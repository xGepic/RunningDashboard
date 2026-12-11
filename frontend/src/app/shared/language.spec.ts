import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { de } from './de';
import { formatDay, language, t } from './language';

describe('t', () => {
  afterEach(() => language.set('en'));

  it('gives the English itself, with its placeholders filled', () => {
    expect(t('{count} Runs', { count: 12 })).toBe('12 Runs');
  });

  it('gives the German once German is picked, and English for a text without German', () => {
    language.set('de');
    expect(t('Settings')).toBe('Einstellungen');
    expect(t('Not a text of the dashboard')).toBe('Not a text of the dashboard');
  });
});

describe('formatDay', () => {
  afterEach(() => language.set('en'));

  it('writes English patterns the German way in German', () => {
    const day = new Date(2026, 0, 9);
    expect(formatDay(day, 'EEEE d MMMM y')).toBe('Friday 9 January 2026');
    language.set('de');
    expect(formatDay(day, 'EEEE d MMMM y')).toBe('Freitag, 9. Jänner 2026');
    expect(formatDay(day, 'd MMM')).toBe('9. Jän.');
    expect(formatDay(day, 'MMMM y')).toBe('Jänner 2026');
  });
});

describe('the German', () => {
  // Run from frontend/; language.ts itself has only examples, in its comments.
  const files = readdirSync('src/app', { recursive: true })
    .filter((file) => /\.(html|ts)$/.test(file) && !file.endsWith('.spec.ts') && !file.endsWith('language.ts'))
    .map((file) => readFileSync(`src/app/${file}`, 'utf-8'));
  // A text in single or in double quotes, as in {{ 'Runs' | t }}, {{ "Stefan's year" | t }} or t('Runs').
  const quoted = String.raw`(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")`;
  const texts = new Set(
    files.flatMap((source) =>
      [...source.matchAll(new RegExp(`${quoted}\\s*\\|\\s*t\\b`, 'g')), ...source.matchAll(new RegExp(`\\bt\\(\\s*${quoted}`, 'g'))].map(
        (match) => (match[1] ?? match[2]).replace(/\\(['"])/g, '$1'),
      ),
    ),
  );

  it('has every text the app passes to t()', () => {
    expect([...texts].filter((text) => !(text in de))).toEqual([]);
  });

  it('keeps the placeholders of the English', () => {
    const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    expect(Object.entries(de).filter(([english, german]) => placeholders(english).join() !== placeholders(german).join())).toEqual([]);
  });
});
