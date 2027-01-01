import { HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { NgxEchartsDirective } from 'ngx-echarts';
import { ChartTheme } from '../shared/chart-theme';
import { PlanWeekDistance, shortWeekLabel, trainingPlanChart } from '../shared/charts';
import { daysBetween, localDate, today } from '../shared/dates';
import { formatDuration } from '../shared/format';
import { LocalDate, Translate, language } from '../shared/language';
import { Units } from '../shared/units';
import { reloadOnSync } from '../sync/reload-on-sync';
import { GoalRace } from './goal-race';
import { GoalRacePanel } from './goal-race-panel';
import { DayKind, PlanDay, PlanWeek, TrainingPlan, dayKinds, weekdays } from './training-plan';
import { DayPlace, TrainingPlanEditor } from './training-plan-editor';

/**
 * The Training Plan of the upcoming Goal Race: its Pace Zones, its distance per week, and each Phase's weeks day by day
 * with the distance planned and run. A day is changed by clicking it. The Goal Races are kept below, where the plan of
 * an earlier one can be picked to look at.
 */
@Component({
  selector: 'app-training-plan-page',
  imports: [GoalRacePanel, LocalDate, NgxEchartsDirective, TrainingPlanEditor, Translate],
  templateUrl: './training-plan-page.html',
  styleUrl: './training-plan-page.scss',
})
export class TrainingPlanPage {
  private readonly theme = inject(ChartTheme);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  protected readonly units = inject(Units);

  protected readonly goalRaces = httpResource<GoalRace[]>(() => '/api/goal-races');

  /** The Goal Race picked from the list below, to look at an earlier plan; none until one is. */
  private readonly pickedId = signal<number | null>(null);

  /** The Goal Race whose plan shows: the one picked, or else the upcoming one, or else the last one run. */
  protected readonly race = computed(() => {
    if (!this.goalRaces.hasValue()) return null;
    // Newest first, and at most one of them is upcoming.
    const races = this.goalRaces.value();
    return races.find((r) => r.id === this.pickedId()) ?? races.find((r) => localDate(r.date) >= today()) ?? races[0] ?? null;
  });

  /** Its id alone, so the plan is not asked for again when the Goal Races are loaded again and the race is still the same. */
  private readonly raceId = computed(() => this.race()?.id);

  /** Its plan; an error (404) while it has none. */
  private readonly planResource = httpResource<TrainingPlan>(() => {
    const id = this.raceId();
    return id === undefined ? undefined : `/api/goal-races/${id}/training-plan`;
  });

  protected readonly plan = computed(() => (this.planResource.hasValue() ? this.planResource.value() : null));

  /** Whether the plan could not be loaded; a 404 only says the race has none yet. */
  protected readonly failed = computed(() => {
    const error = this.planResource.error();
    return !!error && (error as Partial<HttpErrorResponse>).status !== 404;
  });

  protected readonly loading = computed(() => this.planResource.isLoading() && !this.planResource.hasValue());

  protected readonly formatDuration = formatDuration;
  protected readonly weekdays = weekdays;
  protected readonly dayKinds = dayKinds;

  private readonly goalRacePanel = viewChild(GoalRacePanel);
  private readonly editor = viewChild(TrainingPlanEditor);

  /** The plan's weeks, first to last, each with its Phase. */
  private readonly weeks = computed(() => this.plan()?.phases.flatMap((phase) => phase.weeks.map((week) => ({ week, phase }))) ?? []);

  protected readonly chart = computed(() => {
    const weeks = this.weeks().map(({ week, phase }): PlanWeekDistance => {
      const race = this.raceDay(week)?.distance ?? 0;
      return {
        label: `W${week.number}`,
        title: `${shortWeekLabel(week.start)} – ${shortWeekLabel(week.end)} · ${phase.name}`,
        total: week.plannedDistance,
        // The longest of the week's Long Runs and tests.
        longRun: Math.max(0, ...week.days.filter((day) => day !== this.raceDay(week) && (day.kind === 'long' || day.kind === 'race')).map((day) => day.distance ?? 0)),
        race,
        actual: week.actualDistance,
      };
    });
    return weeks.length ? trainingPlanChart(weeks, this.units.unit(), this.theme.colors()) : null;
  });

  constructor() {
    // What was run in the plan's weeks changes as Runs come in.
    reloadOnSync(() => this.planResource.reload());
  }

  protected kindName(kind: DayKind): string {
    return dayKinds.find((option) => option.kind === kind)!.name;
  }

  /** "Mon", or "Mo" in German. */
  protected shortDay(name: string): string {
    return name.slice(0, language() === 'de' ? 2 : 3);
  }

  /** The week's planned distance in whole kilometres or miles; the Goal Race itself apart from the rest of its week: "15 km + 42.2 km". */
  protected planned(week: PlanWeek): string {
    const race = this.raceDay(week)?.distance;
    return race ? `${this.units.distance(week.plannedDistance - race, 0)} + ${this.units.distance(race, 1)}` : this.units.distance(week.plannedDistance, 0);
  }

  /** The week's day of the Goal Race itself, if the race is in that week and planned as a race with a distance. */
  private raceDay(week: PlanWeek): PlanDay | undefined {
    const race = this.race();
    const day = race ? week.days[daysBetween(localDate(week.start), localDate(race.date))] : undefined;
    return day?.kind === 'race' && day.distance ? day : undefined;
  }

  protected editDay(place: DayPlace): void {
    this.editor()?.editDay(place);
  }

  /** Opens the plan's Phases and Pace Zones, or a new plan's. */
  protected editStructure(): void {
    this.editor()?.editStructure();
  }

  /** Shows the Training Plan of a Goal Race from the list below, from its top. */
  protected showPlan(race: GoalRace): void {
    this.pickedId.set(race.id);
    this.host.nativeElement.scrollIntoView();
  }

  /** Opens the Goal Race form below on the race shown. */
  protected editRace(race: GoalRace): void {
    this.goalRacePanel()?.edit(race);
  }

  /** The plan was created or changed; with its length, the race's Training Block changes. */
  protected planSaved(plan: TrainingPlan): void {
    this.planResource.set(plan);
    this.goalRaces.reload();
  }

  /** A Goal Race was added, changed or deleted, or the plan deleted: the plan's weeks may have moved, or be another race's. */
  protected reload(): void {
    this.goalRaces.reload();
    this.planResource.reload();
  }
}
