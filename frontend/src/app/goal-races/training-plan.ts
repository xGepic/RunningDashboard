import { language, t } from '../shared/language';

/** What a Plan Day is for. */
export type DayKind = 'rest' | 'easy' | 'quality' | 'long' | 'swim' | 'race';

/** The Day Kinds, in the order the page's legend has them, each named in the Language. */
export const dayKinds: { kind: DayKind; readonly name: string }[] = [
  { kind: 'rest', get name() { return t('Rest'); } },
  { kind: 'easy', get name() { return t('Easy'); } },
  { kind: 'quality', get name() { return t('Quality'); } },
  { kind: 'long', get name() { return t('Long Run'); } },
  { kind: 'swim', get name() { return t('Swimming'); } },
  { kind: 'race', get name() { return t('Test / Race'); } },
];

/** "7 km Tempo", or the Day Kind's name for a day without a title. */
export function dayTitle(day: PlanDay): string {
  return day.title ?? dayKinds.find((option) => option.kind === day.kind)!.name;
}

/** Whether a day of this kind has a Run, and so can have a distance. */
export function hasRun(kind: DayKind): boolean {
  return kind !== 'rest' && kind !== 'swim';
}

/** What a Training Plan has for one day. */
export interface PlanDay {
  kind: DayKind;
  /** E.g. "7 km Tempo"; null for a day that only has its kind. */
  title: string | null;
  /** E.g. the warm-up and the repeats. */
  note: string | null;
  /** Metres to run; null for a day without a Run. */
  distance: number | null;
  /** The longest Run of the day, as the API tells it, which makes the day done; never for a rest or swimming day. */
  runId?: number | null;
  /** That Run's name on Strava, and its metres. */
  runName?: string | null;
  runDistance?: number | null;
  /** Whether the day went as planned, as the API tells it: a Run was on it, or a rest day is over without an Activity. */
  done?: boolean;
}

/** A Goal Race's Training Plan as GET and PUT /api/goal-races/{id}/training-plan return it. */
export interface TrainingPlan {
  goalRaceId: number;
  /** First to last; the last week of the last Phase is the Race Week. */
  phases: Phase[];
}

/** Consecutive Training Weeks of a plan with one purpose, named by the Athlete. */
export interface Phase {
  name: string;
  note: string | null;
  weeks: PlanWeek[];
}

export interface PlanWeek {
  /** 1 for the plan's first week. */
  number: number;
  /** The Monday, yyyy-MM-dd. */
  start: string;
  /** The Sunday, yyyy-MM-dd. */
  end: string;
  status: 'past' | 'current' | 'future';
  /** Metres: the distances of its days together. */
  plannedDistance: number;
  /** Metres run in it, so far in the current week; null for a future week. */
  actualDistance: number | null;
  /** Monday to Sunday. */
  days: PlanDay[];
}

/** What PUT /api/goal-races/{id}/training-plan takes: the whole plan, a week being only its days. */
export interface TrainingPlanRequest {
  phases: { name: string; note: string | null; weeks: { days: PlanDay[] }[] }[];
}

/** The plan's weeks, first to last, each with its Phase; none without a plan. */
export function weeksOf(plan: TrainingPlan | null): { week: PlanWeek; phase: Phase }[] {
  return plan?.phases.flatMap((phase) => phase.weeks.map((week) => ({ week, phase }))) ?? [];
}

/** Where a day is in a plan: the indexes of its Phase, its week in that Phase, and the day from Monday. */
export interface DayPlace {
  phase: number;
  week: number;
  day: number;
}

/** `plan` with the days at `a` and `b` in each other's place, in whichever weeks they are. */
export function withDaysSwapped(plan: TrainingPlan, a: DayPlace, b: DayPlace): TrainingPlanRequest {
  const phases = plan.phases.map((phase) => ({ name: phase.name, note: phase.note, weeks: phase.weeks.map((week) => ({ days: [...week.days] })) }));
  const days = (place: DayPlace) => phases[place.phase].weeks[place.week].days;
  [days(a)[a.day], days(b)[b.day]] = [days(b)[b.day], days(a)[a.day]];
  return { phases };
}

/** A Phase as a plan is to have it. */
export interface PhaseShape {
  name: string;
  note: string;
  /** How many weeks it is to have. */
  weeks: number;
  /** The plan's Phase its weeks come from, by index; null for a new Phase. */
  from: number | null;
}

/**
 * `plan` with `phases` as its Phases: a Phase keeps its weeks from its first; weeks it no longer has room for go from
 * its end, and new ones are weeks of rest days. `lostWeeks` is how many of the weeks planned so far are not in it.
 */
export function restructured(plan: TrainingPlan, phases: PhaseShape[]): { plan: TrainingPlanRequest; lostWeeks: number } {
  const weeksOfPhase = (phase: PhaseShape) => (phase.from === null ? [] : plan.phases[phase.from].weeks);
  const kept = phases.reduce((sum, phase) => sum + Math.min(phase.weeks, weeksOfPhase(phase).length), 0);
  return {
    plan: {
      phases: phases.map((phase) => ({
        name: phase.name,
        note: phase.note,
        weeks: Array.from({ length: phase.weeks }, (_, i) => weeksOfPhase(phase)[i] ?? emptyWeek()),
      })),
    },
    lostWeeks: weeksOf(plan).length - kept,
  };
}

/** A week of rest days, as a new week of a plan starts. */
export function emptyWeek(): { days: PlanDay[] } {
  return { days: Array.from({ length: 7 }, (): PlanDay => ({ kind: 'rest', title: null, note: null, distance: null })) };
}

/** A day of a Training Week, as the API names it. */
export type Weekday = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

/** A day of a Training Week with its name in the Language, the name's first letter, and the name cut short: "Mon", or "Mo" in German. */
function weekday(day: Weekday, name: () => string): { day: Weekday; readonly name: string; readonly initial: string; readonly short: string } {
  return { day, get name() { return name(); }, get initial() { return name()[0]; }, get short() { return name().slice(0, language() === 'de' ? 2 : 3); } };
}

/** The days of a Training Week, Monday first. */
export const weekdays = [
  weekday('monday', () => t('Monday')),
  weekday('tuesday', () => t('Tuesday')),
  weekday('wednesday', () => t('Wednesday')),
  weekday('thursday', () => t('Thursday')),
  weekday('friday', () => t('Friday')),
  weekday('saturday', () => t('Saturday')),
  weekday('sunday', () => t('Sunday')),
];
