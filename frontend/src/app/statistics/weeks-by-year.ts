import { computed, linkedSignal } from '@angular/core';

/**
 * A chart's Training Weeks, a year at a time: the years that have weeks, newest first; the year chosen, the newest by
 * default and kept across reloads while it still has weeks; the years before and after it, for stepping; and that
 * year's weeks. A week belongs to the year its Monday falls in.
 */
export function weeksByYear<Week extends { start: string }>(all: () => Week[]) {
  const yearOf = (week: Week) => Number(week.start.slice(0, 4));
  const years = computed(() => [...new Set(all().map(yearOf))].sort((a, b) => b - a));
  const selected = linkedSignal<number[], number | null>({
    source: years,
    computation: (years, previous) => (previous?.value != null && years.includes(previous.value) ? previous.value : (years[0] ?? null)),
  });
  const weeks = computed(() => all().filter((w) => yearOf(w) === selected()));
  /** The year `step` places on from the chosen one among the years, newest first; null past either end. */
  const neighbour = (step: number) => computed(() => years()[years().indexOf(selected()!) + step] ?? null);
  return { years, selected, weeks, older: neighbour(1), newer: neighbour(-1) };
}
