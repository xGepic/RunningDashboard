import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgxEchartsDirective } from 'ngx-echarts';
import { AthleteSettings } from '../shared/athlete-settings';
import { Breaks } from '../shared/breaks';
import { ChartTheme } from '../shared/chart-theme';
import {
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
import { Overview, Totals, YearTotals } from '../overview/overview';
import { LocalNumber, Translate, t } from '../shared/language';
import { weeksByYear } from './weeks-by-year';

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

/** Every year at once: the all-time totals, each year's, and the distance and Training Time of a year's Training Weeks. */
@Component({
  selector: 'app-statistics-page',
  imports: [LocalNumber, NgTemplateOutlet, NgxEchartsDirective, RouterLink, Translate],
  templateUrl: './statistics-page.html',
  styleUrl: './statistics-page.scss',
})
export class StatisticsPage {
  private readonly theme = inject(ChartTheme);
  /** Whether the Weekly Time Goal shows in the Training Time chart. */
  private readonly settings = inject(AthleteSettings);
  /** Shaded in the weekly charts. */
  private readonly breaks = inject(Breaks);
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

  /** The years, newest first, each with its share of the longest year's distance. */
  protected readonly yearRows = computed(() => {
    const years = this.years();
    const max = Math.max(1, ...years.map((y) => y.distance));
    return [...years].reverse().map((y) => ({ ...y, share: (y.distance / max) * 100 }));
  });

  /** The weekly distance chart's year. */
  protected readonly distanceYear = weeksByYear(() => (this.overview.hasValue() ? this.overview.value().weeks : []));

  /** The selected year's longest week and its average week. */
  protected readonly weekStats = computed(() => {
    const weeks = this.distanceYear.weeks();
    if (!weeks.length) return null;
    const peak = weeks.reduce((a, b) => (b.distance > a.distance ? b : a));
    const total = weeks.reduce((sum, w) => sum + w.distance, 0);
    return { peak, peakLabel: shortWeekLabel(peak.start), average: total / weeks.length };
  });

  protected readonly weeklyDistance = computed(() => {
    const weeks = this.distanceYear.weeks();
    return weeks.length ? weeklyDistanceChart(weeks, this.units.unit(), this.theme.colors(), this.breaks.list()) : null;
  });

  protected readonly trainingTimeLabel = trainingTimeLabel;
  protected readonly trainingTimeOf = trainingTimeOf;

  /** The legend's swatches, in the Theme's colours. */
  protected readonly trainingTimeSports = computed(() => {
    const colors = this.theme.colors();
    return trainingTimeSports.map((s) => ({ label: s.label(), color: s.color(colors) }));
  });

  /** The Training Time chart's year, chosen apart from the distance chart's. */
  protected readonly trainingTimeYear = weeksByYear(() => (this.overview.hasValue() ? this.overview.value().trainingTime : []));

  /** Seconds; none without a Weekly Time Goal, or while Settings hide it. */
  private readonly weeklyTimeGoal = computed(() =>
    this.settings.showWeeklyTimeGoal() && this.overview.hasValue() ? (this.overview.value().weeklyTimeGoal?.time ?? null) : null,
  );

  /**
   * The selected year's longest week, its average week, the share of its Training Time spent on Rides and Swims, and
   * in how many of its weeks the Weekly Time Goal was met: the current week counts once it is.
   */
  protected readonly trainingTimeStats = computed(() => {
    const weeks = this.trainingTimeYear.weeks();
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
    const weeks = this.trainingTimeYear.weeks();
    return weeks.length ? trainingTimeChart(weeks, this.theme.colors(), this.breaks.list(), this.weeklyTimeGoal()) : null;
  });

  constructor() {
    reloadOnSync(() => this.overview.reload());
    // The page scrolls without a visible scrollbar, as the Overview does.
    const root = inject(DOCUMENT).documentElement;
    root.classList.add('no-scrollbar');
    inject(DestroyRef).onDestroy(() => root.classList.remove('no-scrollbar'));
  }

  /** A column opens its Training Week's Runs. */
  protected openWeek(index: number): void {
    const week = this.distanceYear.weeks()[index];
    if (week) this.router.navigate(['/runs'], { queryParams: { week: week.start } });
  }
}

