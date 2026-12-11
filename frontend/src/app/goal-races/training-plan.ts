import { t } from '../shared/language';

export type PhaseType = 'build' | 'peak' | 'taper';

/** A Goal Race's Training Plan as returned by GET and PUT /api/goal-races/{id}/training-plan. */
export interface TrainingPlan {
  goalRaceId: number;
  /** Training Weeks, including the Race Week; it is the Training Block's length. */
  length: number;
  /** First to last. */
  phases: Phase[];
  /** First week to Race Week. */
  weeks: TrainingPlanWeek[];
}

/** 4 consecutive Training Weeks with one purpose. */
export interface Phase {
  type: PhaseType;
  firstWeeksToRace: number;
  lastWeeksToRace: number;
}

export interface TrainingPlanWeek {
  /** 0 for the Race Week, −1 for the week before, and so on. */
  weeksToRace: number;
  /** The Monday, yyyy-MM-dd. */
  start: string;
  /** The Sunday, yyyy-MM-dd. */
  end: string;
  /** The type of the Phase the week is in. */
  phase: PhaseType;
  /** Metres; null until planned. */
  plannedDistance: number | null;
  /** Metres; null until planned. */
  plannedLongRun: number | null;
  /** Monday first; the days left out are rest days. */
  runningDays: RunningDay[];
  recoveryWeek: boolean;
}

/** A day of a plan week the Athlete plans to run on, and what for. */
export interface RunningDay {
  day: Weekday;
  runType: RunType;
}

/** What a Running Day is planned for. */
export type RunType = 'easy' | 'long' | 'tempo' | 'intervals';

/** What a day of a plan week is planned for: a Run Type, or rest. */
export type DayPlan = RunType | 'rest';

/** The Run Types, in the order the editor offers them; `short` fits a day of the editor's table. */
export const runTypes: { type: RunType; readonly name: string; readonly short: string }[] = [
  { type: 'easy', get name() { return t('Easy'); }, get short() { return t('Easy'); } },
  { type: 'tempo', get name() { return t('Tempo'); }, get short() { return t('Tempo'); } },
  { type: 'intervals', get name() { return t('Intervals'); }, get short() { return t('Int.'); } },
  { type: 'long', get name() { return t('Long'); }, get short() { return t('Long'); } },
];

/** What PUT /api/goal-races/{id}/training-plan takes. */
export interface TrainingPlanRequest {
  length: number;
  phases: PhaseType[];
}

/** What PUT /api/goal-races/{id}/training-plan/weeks takes: the weeks to plan, each at most once. */
export interface TrainingPlanWeeksRequest {
  weeks: TrainingPlanWeekRequest[];
}

/** One week to plan: what PUT .../weeks takes for it. */
export type TrainingPlanWeekRequest = Pick<
  TrainingPlanWeek,
  'weeksToRace' | 'plannedDistance' | 'plannedLongRun' | 'runningDays' | 'recoveryWeek'
>;

/** A day of a Training Week, as the API names it. */
export type Weekday = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

/** A day of a Training Week with its name in the Language, and the name's first letter. */
function weekday(day: Weekday, name: () => string): { day: Weekday; readonly name: string; readonly initial: string } {
  return { day, get name() { return name(); }, get initial() { return name()[0]; } };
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

export const planLengths = [12, 16, 20] as const;

export const phaseWeeks = 4;

/** Each named in the Language. */
export const phaseTypes: { type: PhaseType; readonly name: string }[] = [
  { type: 'build', get name() { return t('Build'); } },
  { type: 'peak', get name() { return t('Peak'); } },
  { type: 'taper', get name() { return t('Taper'); } },
];
