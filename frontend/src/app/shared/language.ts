import { formatDate, formatNumber, registerLocaleData } from '@angular/common';
import localeDeAt from '@angular/common/locales/de-AT';
import { Pipe, PipeTransform, isDevMode, signal } from '@angular/core';
import { de } from './de';

/** The Language the dashboard is shown in, picked in Settings. */
export type Language = 'en' | 'de';

/** In the order Settings offers them, each named in itself. */
export const languages: { language: Language; name: string }[] = [
  { language: 'en', name: 'English' },
  { language: 'de', name: 'Deutsch' },
];

registerLocaleData(localeDeAt);

/**
 * The Language in use; AthleteSettings sets it. A signal of its own, so t() and the formatting helpers follow it without
 * being injected, and whatever reads it (a template, a computed, a chart's options) shows again when it changes.
 */
export const language = signal<Language>('en');

/** The locale for Intl: Austrian German, or the British English the dashboard has always written dates in. */
export function intlLocale(): string {
  return language() === 'de' ? 'de-AT' : 'en-GB';
}

/** The locale for Angular's formatting, which has only American English along with the Austrian German registered above. */
function angularLocale(): string {
  return language() === 'de' ? 'de-AT' : 'en-US';
}

const missing = new Set<string>();

/**
 * `text` in the Language: the English itself, or its German from de.ts; English when there is no German yet. Each `{name}`
 * in it is filled from `values`, e.g. t('{count} Runs', { count: 12 }).
 */
export function t(text: string, values: Record<string, string | number | null> = {}): string {
  let translated = text;
  if (language() === 'de') {
    translated = de[text] ?? text;
    if (!(text in de) && isDevMode() && !missing.has(text)) {
      missing.add(text);
      console.warn(`No German for "${text}"`);
    }
  }
  return translated.replace(/\{(\w+)\}/g, (placeholder, name: string) => (name in values ? String(values[name] ?? '') : placeholder));
}

/** t() in a template: {{ 'Overview' | t }}. Impure, as the Language can change while the text stays the same. */
@Pipe({ name: 't', pure: false })
export class Translate implements PipeTransform {
  transform(text: string, values?: Record<string, string | number | null>): string {
    return t(text, values);
  }
}

/**
 * A date in the Language, from an English pattern such as 'EEEE d MMMM y': German puts a full stop after the day and a
 * comma after the weekday, "Freitag, 11. Dezember 2026".
 */
export function formatDay(value: Date | string | number, format: string): string {
  const pattern = language() === 'de' ? format.replace(/\bd(?= M)/g, 'd.').replace(/\b(E+) d\b/g, '$1, d') : format;
  return formatDate(value, pattern, angularLocale());
}

/** Angular's date pipe in the Language: imported in its place, so templates keep writing `| date: 'd MMM y'`. */
@Pipe({ name: 'date', pure: false })
export class LocalDate implements PipeTransform {
  transform(value: Date | string | number | null | undefined, format = 'mediumDate'): string | null {
    return value === null || value === undefined || value === '' ? null : formatDay(value, format);
  }
}

/** Angular's number pipe in the Language, imported in its place: `| number: '1.0-0'`. */
@Pipe({ name: 'number', pure: false })
export class LocalNumber implements PipeTransform {
  transform(value: number | null | undefined, digitsInfo?: string): string | null {
    return value === null || value === undefined ? null : formatNumber(value, angularLocale(), digitsInfo);
  }
}
