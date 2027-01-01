import { DOCUMENT } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GoalRace } from '../goal-races/goal-race';
import { TrainingPlan } from '../goal-races/training-plan';
import { AthleteSettings } from '../shared/athlete-settings';
import { Breaks } from '../shared/breaks';
import { shortWeekLabel } from '../shared/charts';
import { addDays, isoDate, localDate, mondayOf, today } from '../shared/dates';
import { formatDuration, formatHoursMinutes, formatOneDecimal, formatSwimPace, formatWhole } from '../shared/format';
import { LocalDate, Translate, formatDay, t } from '../shared/language';
import { Units } from '../shared/units';
import { reloadOnSync } from '../sync/reload-on-sync';
import { OnThisDayCard } from './on-this-day-card';
import { Overview, Totals } from './overview';
import { PlanTodayCard } from './plan-today-card';
import { StreakCard } from './streak-card';
import { WeeklyTimeGoalCard } from './weekly-time-goal-card';
import { YearlyGoalCard } from './yearly-goal-card';

/**
 * Where the Athlete stands now: today in the Training Plan, the goals and the Streak, what was run this week, month
 * and year, and the latest activities. Everything about earlier weeks and years is on the Statistics page.
 */
@Component({
  selector: 'app-overview-page',
  imports: [LocalDate, OnThisDayCard, PlanTodayCard, RouterLink, StreakCard, Translate, WeeklyTimeGoalCard, YearlyGoalCard],
  templateUrl: './overview-page.html',
  styleUrl: './overview-page.scss',
})
export class OverviewPage {
  /** Which goals to show. */
  protected readonly settings = inject(AthleteSettings);
  /** Named in the Streak's weeks. */
  protected readonly breaks = inject(Breaks);
  /** Distances and Pace in the Distance Unit. */
  protected readonly units = inject(Units);

  protected readonly now = today();
  protected readonly formatDuration = formatDuration;

  protected readonly overview = httpResource<Overview>(() => '/api/overview');
  private readonly goalRaces = httpResource<GoalRace[]>(() => '/api/goal-races');

  /** The upcoming Goal Race; none without one, or while the races could not be loaded. */
  protected readonly race = computed(() => (this.goalRaces.hasValue() ? (this.goalRaces.value().find((r) => localDate(r.date) >= this.now) ?? null) : null));

  /** Its id alone, so the plan is not asked for again when the Goal Races are loaded again and the race is still the same. */
  private readonly raceId = computed(() => this.race()?.id);

  /** Its plan; an error (404) while it has none. */
  private readonly planResource = httpResource<TrainingPlan>(() => {
    const id = this.raceId();
    return id === undefined ? undefined : `/api/goal-races/${id}/training-plan`;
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

  /**
   * The latest Runs, Rides and Swims as their table shows them, each named by its sport: a Run with its Pace, a Ride
   * with its Avg Speed, and a Swim in metres with its Swim Pace.
   */
  protected readonly latest = computed(() =>
    (this.overview.hasValue() ? this.overview.value().recentActivities : []).map(({ sport, id, name, startLocal, distance, movingTime }) => {
      const perKm = distance > 0 ? movingTime / (distance / 1000) : null;
      const shown = {
        run: { route: ['/runs', id], label: t('Run'), distance: this.units.distance(distance, 1), rate: this.units.pace(perKm) },
        ride: { route: ['/rides', id], label: t('Ride'), distance: this.units.distance(distance, 1), rate: this.units.speed(perKm === null ? null : 3600 / perKm) },
        swim: { route: ['/swims', id], label: t('Swim'), distance: `${formatWhole(distance)} m`, rate: formatSwimPace(perKm === null ? null : perKm / 10) },
      }[sport];
      return { sport, name, startLocal, movingTime, ...shown };
    }),
  );

  constructor() {
    reloadOnSync(() => {
      this.overview.reload();
      this.planResource.reload();
    });
    // The Overview scrolls without a visible scrollbar.
    const root = inject(DOCUMENT).documentElement;
    root.classList.add('no-scrollbar');
    inject(DestroyRef).onDestroy(() => root.classList.remove('no-scrollbar'));
  }

  /** The Yearly Goal or the Weekly Time Goal was set, changed or removed. */
  protected goalChanged(): void {
    this.overview.reload();
  }
}
