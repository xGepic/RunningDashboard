import { t } from './language';

/** The dashboard's colours, picked in Settings; styles.scss has each Theme's colours. */
export type Theme = 'blue' | 'teal' | 'green' | 'orange' | 'red' | 'pink' | 'purple';

/** In the order Settings offers them: around the colour wheel, from Blue. Each name is in the Language. */
export const themes: { theme: Theme; readonly name: string }[] = [
  { theme: 'blue', get name() { return t('Blue'); } },
  { theme: 'teal', get name() { return t('Teal'); } },
  { theme: 'green', get name() { return t('Green'); } },
  { theme: 'orange', get name() { return t('Orange'); } },
  { theme: 'red', get name() { return t('Red'); } },
  { theme: 'pink', get name() { return t('Pink'); } },
  { theme: 'purple', get name() { return t('Purple'); } },
];
