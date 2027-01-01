import { DOCUMENT } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgxEchartsDirective } from 'ngx-echarts';
import { Freshness, formatLoad, freshnessPhase } from '../fitness/freshness';
import { GoalRace } from '../goal-races/goal-race';
import { TrainingPlan } from '../goal-races/training-plan';
import { AthleteSettings } from '../shared/athlete-settings';
import { Breaks } from '../shared/breaks';
import { ChartTheme } from '../shared/chart-theme';
import { shortWeekLabel, weekLabel, weeklyDistanceChart } from '../shared/charts';
import { addDays, isoDate, localDate, mondayOf, today } from '../shared/dates';
import { formatDuration, formatHoursMinutes, formatOneDecimal } from '../shared/format';
import { LocalDate, Translate, formatDay, t } from '../shared/language';
import { Units } from '../shared/units';
import { reloadOnSync } from '../sync/reload-on-sync';
import { OnThisDayCard } from './on-this-day-card';
import { Overview, Totals } from './overview';
import { PlanTodayCard } from './plan-today-card';
import { StreakCard } from './streak-card';
import { WeeklyTimeGoalCard } from './weekly-time-goal-card';
import { YearlyGoalCard } from './yearly-goal-card';

/** How many Training Weeks the weekly chart goes back, the current one included. */
const chartWeeks = 12;

/**
 * Where the Athlete stands now: today in the Training Plan, the goals and the Streak, what was run this week, month
 * and year, the last weeks, the latest Runs and today's Form. Everything about earlier years is on the Statistics page.
 */
@Component({
  selector: 'app-overview-page',
  imports: [LocalDate, NgxEchartsDirective, OnThisDayCard, PlanTodayCard, RouterLink, StreakCard, Translate, WeeklyTimeGoalCard, YearlyGoalCard],
  templateUrl: './overview-page.html',
  styleUrl: './overview-page.scss',
})
export class OverviewPage {
  private readonly theme = inject(ChartTheme);
  /** Which goals to show. */
  protected readonly settings = inject(AthleteSettings);
  /** Shaded in the weekly chart and named in the Streak's weeks. */
  protected readonly breaks = inject(Breaks);
  private readonly router = inject(Router);
  /** Distances and Pace in the Distance Unit. */
  protected readonly units = inject(Units);

  protected readonly now = today();
  protected readonly weekLabel = weekLabel;
  protected readonly formatDuration = formatDuration;

  protected readonly overview = httpResource<Overview>(() => '/api/overview');
  private readonly goalRaces = httpResource<GoalRace[]>(() => '/api/goal-races');
  private readonly freshness = httpResource<Freshness>(() => '/api/fitness/freshness');

  /** The upcoming Goal Race; none without one, or while the races could not be loaded. */
  protected readonly race = computed(() => (this.goalRaces.hasValue() ? (this.goalRaces.value().find((r) => localDate(r.date) >= this.now) ?? null) : null));

  /** Its plan; an error (404) while it has none. */
  private readonly planResource = httpResource<TrainingPlan>(() => {
    const race = this.race();
    return race ? `/api/goal-races/${race.id}/training-plan` : undefined;
  });

  protected readonly plan = computed(() => (this.planResource.hasValue() ? this.planResource.value() : null));

  /** Whether the plan is still being asked for the first time, so it is not yet known whether the race has one. */
  protected readonly planLoading = computed(() => this.planResource.isLoading() && !this.planResource.hasValue());

  /** Metres run so far this year, for the Yearly Goal. */
  protected readonly thisYearsDistance = computed(() => (this.overview.hasValue() ? this.overview.value().current.year.distance : 0));

  /** How many cards the goal row has, for its layout: the goals shown, the Streak, and On this day when it has Runs. */
  protected readonly goalRowCards = computed(() => {
    const overview = this.overview.hasValue() ? this.overview.value() : null;
    return [
      this.settings.showYearlyGoal(),
      this.settings.showWeeklyTimeGoal() && !!overview?.thisWeek,
      !!overview?.streak,
      !!overview?.onThisDay,
    ].filter(Boolean).length;
  });

  /** What was run in the current Training Week, month and year. */
  protected readonly numbers = computed(() => {
    if (!this.overview.hasValue()) return [];
    const { week, month, year } = this.overview.value().current;
    const monday = mondayOf(this.now);
    const of = (label: string, when: string, totals: Totals) => ({
      label,
      when,
      distance: formatOneDecimal(this.units.fromMetres(totals.distance)),
      runs: totals.runs,
      movingTime: formatHoursMinutes(totals.movingTime),
    });
    return [
      of(t('This week'), `${shortWeekLabel(isoDate(monday))} – ${shortWeekLabel(isoDate(addDays(monday, 6)))}`, week),
      of(t('This month'), formatDay(this.now, 'MMMM'), month),
      of(t('This year'), String(this.now.getFullYear()), year),
    ];
  });

  /** The last Training Weeks up to the current one, oldest first. */
  protected readonly recentWeeks = computed(() => (this.overview.hasValue() ? this.overview.value().weeks.slice(-chartWeeks) : []));

  /** Metres the Training Plan planned, by the Monday of each of its weeks. */
  private readonly planned = computed(() => new Map(this.plan()?.phases.flatMap((phase) => phase.weeks.map((week) => [week.start, week.plannedDistance] as const)) ?? []));

  /** The weeks as the table under the chart has them: what the plan planned beside what was run. */
  protected readonly weekRows = computed(() => this.recentWeeks().map((week) => ({ ...week, planned: this.planned().get(week.start) ?? null })));

  protected readonly weeklyDistance = computed(() => {
    const weeks = this.recentWeeks();
    return weeks.length ? weeklyDistanceChart(weeks, this.units.unit(), this.theme.colors(), this.breaks.list(), this.planned()) : null;
  });

  /** Where the Athlete is in their training today, with today's figures; none without Runs. */
  protected readonly form = computed(() => {
    if (!this.freshness.hasValue()) return null;
    const { days, races } = this.freshness.value();
    const last = days.at(-1);
    const phase = freshnessPhase(days, races);
    return last && phase ? { phase, fitness: formatLoad(last.fitness), fatigue: formatLoad(last.fatigue), form: formatLoad(last.form, true) } : null;
  });

  constructor() {
    reloadOnSync(() => {
      this.overview.reload();
      this.planResource.reload();
      this.freshness.reload();
    });
    // The Overview scrolls without a visible scrollbar.
    const root = inject(DOCUMENT).documentElement;
    root.classList.add('no-scrollbar');
    inject(DestroyRef).onDestroy(() => root.classList.remove('no-scrollbar'));
  }

  /** A Run's Pace in the Distance Unit. */
  protected pace(run: { distance: number; movingTime: number }): string {
    return this.units.pace(run.distance > 0 ? run.movingTime / (run.distance / 1000) : null);
  }

  /** A column opens its Training Week's Runs. */
  protected openWeek(index: number): void {
    const week = this.recentWeeks()[index];
    if (week) this.router.navigate(['/runs'], { queryParams: { week: week.start } });
  }

  /** The Yearly Goal or the Weekly Time Goal was set, changed or removed. */
  protected goalChanged(): void {
    this.overview.reload();
  }
}
