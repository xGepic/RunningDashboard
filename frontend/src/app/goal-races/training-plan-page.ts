import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgxEchartsDirective } from 'ngx-echarts';
import { ChartTheme } from '../shared/chart-theme';
import { PlanWeekDistance, shortWeekLabel, trainingPlanChart } from '../shared/charts';
import { daysBetween, localDate } from '../shared/dates';
import { formatDuration } from '../shared/format';
import { LocalDate, Translate, t } from '../shared/language';
import { prefersReducedMotion } from '../shared/motion';
import { Units } from '../shared/units';
import { GoalRace, upcomingRace } from './goal-race';
import { GoalRacePanel } from './goal-race-panel';
import { GoalRacePlan } from './goal-race-plan';
import { DayPlace, PlanDay, PlanWeek, dayKinds, dayTitle, hasRun, weekdays, weeksOf, withDaysSwapped } from './training-plan';
import { TrainingPlanEditor } from './training-plan-editor';

/**
 * The Training Plan of the upcoming Goal Race: how far along it is, its distance per week, and each Phase's weeks day by
 * day with the distance planned and run. A day changes places with the one it is dragged onto, and leads to the Run
 * that was on it.
 * The Goal Races are kept below, where the plan of an earlier one can be picked to look at.
 */
@Component({
  selector: 'app-training-plan-page',
  imports: [GoalRacePanel, LocalDate, NgxEchartsDirective, RouterLink, TrainingPlanEditor, Translate],
  templateUrl: './training-plan-page.html',
  styleUrl: './training-plan-page.scss',
})
export class TrainingPlanPage {
  private readonly theme = inject(ChartTheme);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  protected readonly units = inject(Units);

  /** The Goal Race picked from the list below, to look at an earlier plan; none until one is. */
  private readonly pickedId = signal<number | null>(null);

  /** The Goal Races, and the plan of the one picked, or else of the upcoming one, or else of the last one run. */
  protected readonly plans = new GoalRacePlan((races) => races.find((race) => race.id === this.pickedId()) ?? upcomingRace(races) ?? races[0] ?? null);
  protected readonly goalRaces = this.plans.goalRaces;
  protected readonly race = this.plans.race;
  protected readonly plan = this.plans.plan;

  protected readonly formatDuration = formatDuration;
  protected readonly weekdays = weekdays;
  protected readonly dayKinds = dayKinds;
  protected readonly dayTitle = dayTitle;

  /** The number of the week whose column was clicked last; none until one is. */
  protected readonly shownWeek = signal<number | null>(null);

  /** The day being dragged, and the other day it is over; none while no day is. */
  protected readonly dragged = signal<DayPlace | null>(null);
  protected readonly dropTarget = signal<DayPlace | null>(null);

  private readonly goalRacePanel = viewChild(GoalRacePanel);
  private readonly editor = viewChild(TrainingPlanEditor);

  /** The plan's weeks, first to last, each with its Phase. */
  private readonly weeks = computed(() => weeksOf(this.plan()));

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
        current: week.status === 'current',
      };
    });
    return weeks.length ? trainingPlanChart(weeks, this.units.unit(), this.theme.colors()) : null;
  });

  /** How far along the plan is: the week today is in, if any, and what was run and done of all of it and of each Phase. */
  protected readonly progress = computed(() => {
    const plan = this.plan();
    return plan && {
      week: this.weeks().find(({ week }) => week.status === 'current')?.week.number,
      weeks: this.weeks().length,
      all: this.done(plan.phases.flatMap((phase) => phase.weeks)),
      phases: plan.phases.map((phase) => this.done(phase.weeks)),
    };
  });

  /** "84 km of 912 km run · 11 of 80 Runs done": all that `weeks` plan, whether their days have come or not. */
  private done(weeks: PlanWeek[]): string {
    const sum = (distances: (number | null)[]) => distances.reduce((total: number, distance) => total + (distance ?? 0), 0);
    const runs = weeks.flatMap((week) => week.days).filter((day) => hasRun(day.kind));
    const distance = t('{run} of {planned} run', {
      run: this.units.distance(sum(weeks.map((week) => week.actualDistance)), 0),
      planned: this.units.distance(sum(weeks.map((week) => week.plannedDistance)), 0),
    });
    return `${distance} · ${t('{done} of {all} Runs done', { done: runs.filter((day) => day.runId).length, all: runs.length })}`;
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

  /** Brings the week of a clicked column into view, and marks it. */
  protected showWeek(index: number): void {
    this.shownWeek.set(index + 1);
    this.host.nativeElement
      .querySelector(`tr[data-week="${index + 1}"]`)
      ?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  protected isAt(place: DayPlace | null, phase: number, week: number, day: number): boolean {
    return place?.phase === phase && place.week === week && place.day === day;
  }

  protected dragStart(event: DragEvent, place: DayPlace): void {
    // Firefox drags nothing without data.
    event.dataTransfer?.setData('text/plain', '');
    this.dragged.set(place);
  }

  /** Lets the dragged day be dropped on any other day of the plan. */
  protected dragOver(event: DragEvent, phase: number, week: number, day: number): void {
    const dragged = this.dragged();
    if (!dragged || this.isAt(dragged, phase, week, day)) return;
    event.preventDefault();
    // This comes many times a second.
    if (!this.isAt(this.dropTarget(), phase, week, day)) this.dropTarget.set({ phase, week, day });
  }

  /** The two days change places; the weeks' planned distances come back with the saved plan. */
  protected async drop(event: DragEvent): Promise<void> {
    event.preventDefault();
    const [from, to, plan] = [this.dragged(), this.dropTarget(), this.plan()];
    this.dragEnd();
    if (!from || !to || !plan || this.plans.saving()) return;
    const errors = await this.plans.save(withDaysSwapped(plan, from, to));
    // No form is open to tell it in.
    if (errors.length) alert(errors.join('\n'));
  }

  protected dragEnd(): void {
    this.dragged.set(null);
    this.dropTarget.set(null);
  }

  /** Opens the plan's Phases, or a new plan's. */
  protected editStructure(): void {
    this.editor()?.editStructure();
  }

  /** Shows the Training Plan of a Goal Race from the list below, from its top. */
  protected showPlan(race: GoalRace): void {
    this.pickedId.set(race.id);
    this.shownWeek.set(null);
    this.host.nativeElement.scrollIntoView();
  }

  /** Opens the Goal Race form below on the race shown. */
  protected editRace(race: GoalRace): void {
    this.goalRacePanel()?.edit(race);
  }

}
