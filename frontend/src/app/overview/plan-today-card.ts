import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GoalRace } from '../goal-races/goal-race';
import { PlanDay, TrainingPlan, dayKinds, weekdays } from '../goal-races/training-plan';
import { daysBetween, localDate, today } from '../shared/dates';
import { formatDuration } from '../shared/format';
import { LocalDate, Translate, language } from '../shared/language';
import { Units } from '../shared/units';

/**
 * Today in the upcoming Goal Race's Training Plan: today's Plan Day and tomorrow's, the plan's current week day by day
 * with the distance planned and run, and the days left to race day. Before the plan's first week, when it starts;
 * without a plan, the way to make one.
 */
@Component({
  selector: 'app-plan-today-card',
  imports: [LocalDate, NgTemplateOutlet, RouterLink, Translate],
  templateUrl: './plan-today-card.html',
  styleUrl: './plan-today-card.scss',
})
export class PlanTodayCard {
  readonly race = input.required<GoalRace>();
  /** None while the race has no Training Plan. */
  readonly plan = input.required<TrainingPlan | null>();

  protected readonly units = inject(Units);
  protected readonly formatDuration = formatDuration;
  protected readonly now = today();

  protected readonly daysToRace = computed(() => daysBetween(this.now, localDate(this.race().date)));

  /** The plan's current week with today in it, or its first week while the plan has not begun; none without a plan. */
  protected readonly view = computed(() => {
    const weeks = this.plan()?.phases.flatMap((phase) => phase.weeks.map((week) => ({ week, phase: phase.name }))) ?? [];
    const index = weeks.findIndex(({ week }) => week.status !== 'past');
    if (index < 0) return null;
    const { week, phase } = weeks[index];
    // No day of a week still to come is today.
    const todayIndex = week.status === 'current' ? daysBetween(localDate(week.start), this.now) : -1;
    return {
      week,
      phase,
      weekCount: weeks.length,
      today: week.days[todayIndex] ?? null,
      // On a Sunday, the next week's Monday; none on race day.
      tomorrow: todayIndex < 0 ? null : (week.days[todayIndex + 1] ?? weeks[index + 1]?.week.days[0] ?? null),
      daysToStart: daysBetween(this.now, localDate(week.start)),
      days: week.days.map((day, i) => ({ day, name: weekdays[i].name, today: i === todayIndex, past: i < todayIndex })),
      progress: week.plannedDistance > 0 ? Math.min(100, ((week.actualDistance ?? 0) / week.plannedDistance) * 100) : 0,
    };
  });

  /** "7 km Tempo", or the Day Kind's name for a day without a title. */
  protected title(day: PlanDay): string {
    return day.title ?? dayKinds.find((option) => option.kind === day.kind)!.name;
  }

  /** "Mon", or "Mo" in German. */
  protected shortDay(name: string): string {
    return name.slice(0, language() === 'de' ? 2 : 3);
  }
}
