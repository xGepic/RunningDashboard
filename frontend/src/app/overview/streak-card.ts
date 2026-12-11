import { Component, computed, input } from '@angular/core';
import { Break, breakLabel, breaksInWeek, kindLabel } from '../shared/breaks';
import { shortWeekLabel, weekLabel } from '../shared/charts';
import { daysSinceMonday, today } from '../shared/dates';
import { Streak } from './overview';
import { Translate, t } from '../shared/language';

/**
 * The Streak: how many Training Weeks in a row have a Run, and what this week still needs to keep it up. A week without
 * a Run in a Break is named by it; the Streak counts as it would without Breaks.
 */
@Component({
  selector: 'app-streak-card',
  imports: [Translate],
  templateUrl: './streak-card.html',
  styleUrl: './streak-card.scss',
})
export class StreakCard {
  readonly streak = input.required<Streak>();
  readonly breaks = input<readonly Break[]>([]);

  /** "week" or "weeks", for the current Streak. */
  protected readonly unit = computed(() => weeks(this.streak().current));

  /** "6 Jul", the Monday the current Streak started on, with its year when that is not this one; none while it is 0. */
  protected readonly since = computed(() => {
    const start = this.streak().start;
    if (!start) return null;
    return start.slice(0, 4) === String(today().getFullYear()) ? shortWeekLabel(start) : weekLabel(start);
  });

  /** What this week means for the Streak; worked out again whenever the Streak is reloaded, so a new day counts. */
  protected readonly status = computed(() => {
    const { current, thisWeekHasRun, recentWeeks } = this.streak();
    if (thisWeekHasRun) return { text: t('This week ✓'), warning: false };
    const thisWeek = recentWeeks.at(-1);
    const onBreak = thisWeek ? breaksInWeek(this.breaks(), thisWeek.start)[0] : undefined;
    if (onBreak) return { text: t('Break this week: {break}', { break: breakLabel(onBreak) }), warning: false };
    if (current === 0) {
      // The week that ended it, if it was in a Break.
      const lastWeek = recentWeeks.at(-2);
      const endedBy = lastWeek && !lastWeek.hasRun ? breaksInWeek(this.breaks(), lastWeek.start)[0] : undefined;
      return endedBy
        ? { text: t('The Streak ended in a Break ({kind}) · Run this week to start a new one', { kind: kindLabel(endedBy.kind) }), warning: false }
        : { text: t('Run this week to start a new Streak'), warning: false };
    }
    // Days of this Training Week still to come, today included: 7 on Monday, 1 on Sunday.
    const daysLeft = 7 - daysSinceMonday(today());
    if (daysLeft === 1) return { text: t('Last day to keep the Streak'), warning: true };
    return { text: t('This week still needs a Run · {days} days left', { days: daysLeft }), warning: false };
  });

  /** The recent weeks as squares; the last is the current week, outlined (pending) until it has a Run. */
  protected readonly recentWeeks = computed(() => {
    const recent = this.streak().recentWeeks;
    return recent.map((week, i) => {
      const isThisWeek = i === recent.length - 1;
      const label = isThisWeek ? t('This week') : t('Week of {date}', { date: shortWeekLabel(week.start) });
      const onBreak = week.hasRun ? undefined : breaksInWeek(this.breaks(), week.start)[0];
      const run = week.hasRun ? t('Run') : isThisWeek ? t('no Run yet') : t('no Run');
      return {
        start: week.start,
        hasRun: week.hasRun,
        pending: isThisWeek && !week.hasRun,
        breakKind: onBreak ? `break-${onBreak.kind}` : '',
        title: `${label}: ${run}${onBreak ? ` · ${breakLabel(onBreak)}` : ''}`,
      };
    });
  });

  protected readonly recentLabel = computed(() => {
    const recent = this.streak().recentWeeks;
    const onBreak = this.recentWeeks().filter((w) => w.breakKind).length;
    const withRun = recent.filter((w) => w.hasRun).length;
    const label =
      recent.length === 1
        ? t('The last Training Week: {runs} with a Run', { runs: withRun })
        : t('The last {count} Training Weeks: {runs} with a Run', { count: recent.length, runs: withRun });
    return onBreak ? t('{label}, {count} without one in a Break', { label, count: onBreak }) : label;
  });

  /** None while the current Streak is the longest; it ties a past one at most, and then it counts as the longest. */
  protected readonly longest = computed(() => {
    const { current, longest } = this.streak();
    if (current === longest.weeks) return null;
    return `${longest.weeks} ${weeks(longest.weeks)} · ${dateRange(longest.start, longest.end)}`;
  });
}

function weeks(count: number): string {
  return count === 1 ? t('week') : t('weeks');
}

/** "6 Jan – 15 Jun 2025", or "30 Dec 2024 – 15 Jun 2025" across a year's end; from two yyyy-MM-dd dates. */
function dateRange(start: string, end: string): string {
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${sameYear ? shortWeekLabel(start) : weekLabel(start)} – ${weekLabel(end)}`;
}
