import { signal } from '@angular/core';
import { weeksByYear } from './weeks-by-year';

describe('weeksByYear', () => {
  const week = (start: string) => ({ start });

  it('lists the years newest first and shows the newest by default, by the year of each Monday', () => {
    const { years, selected, weeks, older, newer } = weeksByYear(() => [week('2024-12-30'), week('2025-06-02'), week('2026-01-05')]);

    expect(years()).toEqual([2026, 2025, 2024]);
    expect(selected()).toBe(2026);
    expect([older(), newer()]).toEqual([2025, null]);
    expect(weeks()).toEqual([week('2026-01-05')]);
  });

  it('keeps the chosen year across reloads while it still has weeks, and falls back to the newest', () => {
    const all = signal([week('2025-06-02'), week('2026-01-05')]);
    const { selected, weeks } = weeksByYear(all);

    selected.set(2025);
    all.set([week('2025-06-02'), week('2025-06-09'), week('2026-01-05')]);
    expect(selected()).toBe(2025);
    expect(weeks()).toEqual([week('2025-06-02'), week('2025-06-09')]);

    all.set([week('2026-01-05')]);
    expect(selected()).toBe(2026);
  });

  it('has no year without weeks', () => {
    expect(weeksByYear(() => []).selected()).toBeNull();
  });
});
