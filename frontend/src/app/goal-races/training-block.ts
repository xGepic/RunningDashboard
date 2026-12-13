import { addDays, daysBetween, mondayOf } from '../shared/dates';

/** A week of a Training Block, as its timeline shows it. */
export interface BlockWeek {
  /** 1 for the block's first week. */
  number: number;
  monday: Date;
  /** The last week is the race week, whatever today is. */
  state: 'done' | 'current' | 'upcoming' | 'race';
  /** Its bar's opacity, growing towards race day. */
  alpha: number;
}

/** The Monday a Training Block of `weeks` weeks starts, its last week being the race's (as the backend's TrainingBlock.Ending). */
export function blockStart(race: Date, weeks: number): Date {
  return addDays(mondayOf(race), -(weeks - 1) * 7);
}

/**
 * The Training Block's weeks from `start` (a Monday) to the race week, and the one today falls in, counting the race
 * week; none before the block or after the race week.
 */
export function blockTimeline(start: Date, race: Date, today: Date): { weeks: BlockWeek[]; currentWeek: number | null } {
  const count = Math.floor(daysBetween(start, race) / 7) + 1;
  const weeks = Array.from({ length: count }, (_, i): BlockWeek => {
    const monday = addDays(start, i * 7);
    const days = daysBetween(monday, today);
    const state = i === count - 1 ? 'race' : days >= 7 ? 'done' : days >= 0 ? 'current' : 'upcoming';
    return { number: i + 1, monday, state, alpha: 0.18 + (0.5 * i) / count };
  });
  const sinceStart = daysBetween(start, today);
  const currentWeek = sinceStart >= 0 && sinceStart < count * 7 ? Math.floor(sinceStart / 7) + 1 : null;
  return { weeks, currentWeek };
}
