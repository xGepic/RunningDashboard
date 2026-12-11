import { DOCUMENT } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, linkedSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgxEchartsDirective } from 'ngx-echarts';
import { AthleteSettings } from '../shared/athlete-settings';
import { Breaks } from '../shared/breaks';
import { ChartTheme } from '../shared/chart-theme';
import {
  TrainingTimeWeek,
  WeekDistance,
  shortWeekLabel,
  trainingTimeChart,
  trainingTimeLabel,
  trainingTimeOf,
  trainingTimeSports,
  weekLabel,
  weeklyDistanceChart,
} from '../shared/charts';
import { isoDate, mondayOf, today } from '../shared/dates';
import { formatWhole } from '../shared/format';
import { Units } from '../shared/units';
import { reloadOnSync } from '../sync/reload-on-sync';
import { OnThisDayCard } from './on-this-day-card';
import { Overview, Totals, YearTotals } from './overview';
import { StreakCard } from './streak-card';
import { WeeklyTimeGoalCard } from './weekly-time-goal-card';
import { YearlyGoalCard } from './yearly-goal-card';
import { LocalNumber, Translate, t } from '../shared/language';

/** One all-time total, with the same figure per year for its mini bars. */
interface Kpi {
  label: string;
  value: string;
  unit: string;
  icon: string;
  years: { year: number; value: string; height: number; current: boolean }[];
}

/** `unit` and `scale` null: in the Distance Unit. */
const kpiDefinitions: { readonly label: string; unit: string | null; icon: string; of: (t: Totals) => number; scale: number | null }[] = [
  { get label() { return t('Runs'); }, unit: '', icon: 'M3 12h4l3-7 4 14 3-7h4', of: (t) => t.runs, scale: 1 },
  { get label() { return t('Distance'); }, unit: null, icon: 'M4 19l5-14 4 9 3-5 4 10', of: (t) => t.distance, scale: null },
  { get label() { return t('Moving Time'); }, unit: 'h', icon: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', of: (t) => t.movingTime, scale: 3600 },
  { get label() { return t('Elevation gain'); }, unit: 'm', icon: 'M3 19l6-9 4 5 3-4 5 8z', of: (t) => t.elevationGain, scale: 1 },
];

@Component({
  selector: 'app-overview-page',
  imports: [LocalNumber, NgxEchartsDirective, OnThisDayCard, RouterLink, StreakCard, WeeklyTimeGoalCard, YearlyGoalCard, Translate],
  templateUrl: './overview-page.html',
  styleUrl: './overview-page.scss',
})
export class OverviewPage {
  private readonly theme = inject(ChartTheme);
  /** Which goals to show. */
  protected readonly settings = inject(AthleteSettings);
  /** Shaded in the weekly charts and named in the Streak's weeks. */
  protected readonly breaks = inject(Breaks);
  private readonly router = inject(Router);

  protected readonly overview = httpResource<Overview>(() => '/api/overview');
  /** Distances in the Distance Unit; elevation stays in metres. */
  protected readonly units = inject(Units);
  protected readonly weekLabel = weekLabel;
  protected readonly formatWhole = formatWhole;
  protected readonly thisYear = new Date().getFullYear();

  /** The years, oldest first. */
  private readonly years = computed<YearTotals[]>(() =>
    this.overview.hasValue() ? [...this.overview.value().years].sort((a, b) => a.year - b.year) : [],
  );

  protected readonly kpis = computed<Kpi[]>(() => {
    if (!this.overview.hasValue()) return [];
    const { totals } = this.overview.value();
    const years = this.years();
    const metresPerUnit = this.units.toMetres(1);
    return kpiDefinitions.map((kpi) => {
      const max = Math.max(1, ...years.map(kpi.of));
      const scale = kpi.scale ?? metresPerUnit;
      return {
        label: kpi.label,
        unit: kpi.unit ?? this.units.unit(),
        icon: kpi.icon,
        value: formatWhole(kpi.of(totals) / scale),
        years: years.map((y) => ({
          year: y.year,
          value: formatWhole(kpi.of(y) / scale),
          height: Math.max(4, (kpi.of(y) / max) * 100),
          current: y.year === this.thisYear,
        })),
      };
    });
  });

  /** Metres run so far this year. */
  protected readonly thisYearsDistance = computed(() => this.years().find((y) => y.year === this.thisYear)?.distance ?? 0);

  /** The years, newest first, each with its share of the longest year's distance. */
  protected readonly yearRows = computed(() => {
    const years = this.years();
    const max = Math.max(1, ...years.map((y) => y.distance));
    return [...years].reverse().map((y) => ({ ...y, share: (y.distance / max) * 100 }));
  });

  /** Years that have Training Weeks, newest first. A week belongs to the year its Monday falls in. */
  protected readonly weekYears = computed(() => {
    const weeks = this.overview.hasValue() ? this.overview.value().weeks : [];
    return [...new Set(weeks.map(weekYear))].sort((a, b) => b - a);
  });

  /** Defaults to the newest year, and keeps the chosen year across reloads while it still has weeks. */
  protected readonly selectedYear = linkedSignal<number[], number | null>({
    source: this.weekYears,
    computation: (years, previous) =>
      previous?.value != null && years.includes(previous.value) ? previous.value : (years[0] ?? null),
  });

  protected readonly selectedWeeks = computed(() => {
    const weeks = this.overview.hasValue() ? this.overview.value().weeks : [];
    return weeks.filter((w) => weekYear(w) === this.selectedYear());
  });

  /** The selected year's longest week and its average week. */
  protected readonly weekStats = computed(() => {
    const weeks = this.selectedWeeks();
    if (!weeks.length) return null;
    const peak = weeks.reduce((a, b) => (b.distance > a.distance ? b : a));
    const total = weeks.reduce((sum, w) => sum + w.distance, 0);
    return { peak, peakLabel: shortWeekLabel(peak.start), average: total / weeks.length };
  });

  protected readonly weeklyDistance = computed(() => {
    const weeks = this.selectedWeeks();
    return weeks.length ? weeklyDistanceChart(weeks, this.units.unit(), this.theme.colors(), this.breaks.list()) : null;
  });

  protected readonly trainingTimeLabel = trainingTimeLabel;
  protected readonly trainingTimeOf = trainingTimeOf;

  /** The legend's swatches, in the Theme's colours. */
  protected readonly trainingTimeSports = computed(() => {
    const colors = this.theme.colors();
    return trainingTimeSports.map((s) => ({ label: s.label(), color: s.color(colors) }));
  });

  /** Years that have Training Time, newest first. */
  protected readonly trainingTimeYears = computed(() => {
    const weeks = this.overview.hasValue() ? this.overview.value().trainingTime : [];
    return [...new Set(weeks.map(weekYear))].sort((a, b) => b - a);
  });

  /** Chosen apart from the distance chart's year; defaults to the newest and is kept across reloads like it. */
  protected readonly selectedTrainingTimeYear = linkedSignal<number[], number | null>({
    source: this.trainingTimeYears,
    computation: (years, previous) =>
      previous?.value != null && years.includes(previous.value) ? previous.value : (years[0] ?? null),
  });

  protected readonly selectedTrainingTime = computed(() => {
    const weeks = this.overview.hasValue() ? this.overview.value().trainingTime : [];
    return weeks.filter((w) => weekYear(w) === this.selectedTrainingTimeYear());
  });

  /** Seconds; none without a Weekly Time Goal, or while Settings hide it. */
  private readonly weeklyTimeGoal = computed(() =>
    this.settings.showWeeklyTimeGoal() && this.overview.hasValue() ? (this.overview.value().weeklyTimeGoal?.time ?? null) : null,
  );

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

  /**
   * The selected year's longest week, its average week, the share of its Training Time spent on Rides and Swims, and
   * in how many of its weeks the Weekly Time Goal was met: the current week counts once it is.
   */
  protected readonly trainingTimeStats = computed(() => {
    const weeks = this.selectedTrainingTime();
    const total = weeks.reduce((sum, w) => sum + trainingTimeOf(w), 0);
    if (total === 0) return null;
    const peak = weeks.reduce((a, b) => (trainingTimeOf(b) > trainingTimeOf(a) ? b : a));
    const crossTraining = weeks.reduce((sum, w) => sum + w.rides + w.swims, 0);
    const goal = this.weeklyTimeGoal();
    const met = goal === null ? 0 : weeks.filter((w) => trainingTimeOf(w) >= goal).length;
    const thisWeek = isoDate(mondayOf(today()));
    const unfinished = goal !== null && weeks.some((w) => w.start === thisWeek && trainingTimeOf(w) < goal) ? 1 : 0;
    return {
      peak: trainingTimeOf(peak),
      peakLabel: shortWeekLabel(peak.start),
      average: total / weeks.length,
      crossTrainingShare: Math.round((crossTraining / total) * 100),
      goalMet: goal === null ? null : { weeks: met, of: weeks.length - unfinished },
    };
  });

  protected readonly trainingTime = computed(() => {
    const weeks = this.selectedTrainingTime();
    return weeks.length ? trainingTimeChart(weeks, this.theme.colors(), this.breaks.list(), this.weeklyTimeGoal()) : null;
  });

  constructor() {
    reloadOnSync(() => this.overview.reload());
    // The Overview scrolls without a visible scrollbar.
    const root = inject(DOCUMENT).documentElement;
    root.classList.add('no-scrollbar');
    inject(DestroyRef).onDestroy(() => root.classList.remove('no-scrollbar'));
  }

  /** A column opens its Training Week's Runs. */
  protected openWeek(index: number): void {
    const week = this.selectedWeeks()[index];
    if (week) this.router.navigate(['/runs'], { queryParams: { week: week.start } });
  }

  /** The Yearly Goal was set, changed or removed. */
  protected goalChanged(): void {
    this.overview.reload();
  }
}

function weekYear(week: WeekDistance | TrainingTimeWeek): number {
  return Number(week.start.slice(0, 4));
}

