import { PlanDay, PlanWeek, TrainingPlan, restructured, withDaysSwapped } from './training-plan';

const day = (title: string): PlanDay => ({ kind: 'easy', title, note: null, distance: 5000 });
const week = (number: number): PlanWeek => ({
  number, start: '2027-05-03', end: '2027-05-09', status: 'future', plannedDistance: 35000, actualDistance: null,
  days: Array.from({ length: 7 }, (_, i) => day(`W${number} day ${i + 1}`)),
});

/** Three weeks of "Base", then the Race Week as "Taper". */
const plan: TrainingPlan = {
  goalRaceId: 1,
  phases: [
    { name: 'Base', note: 'Easy.', weeks: [week(1), week(2), week(3)] },
    { name: 'Taper', note: null, weeks: [week(4)] },
  ],
};

const titles = (days: PlanDay[]) => days.map((d) => d.title);

describe('withDaysSwapped', () => {
  it('puts two days in each other\'s place, also from one Phase to another, and leaves every other day', () => {
    const swapped = withDaysSwapped(plan, { phase: 0, week: 2, day: 6 }, { phase: 1, week: 0, day: 0 });

    expect(swapped.phases[0].weeks[2].days[6].title).toBe('W4 day 1');
    expect(swapped.phases[1].weeks[0].days[0].title).toBe('W3 day 7');
    expect(titles(swapped.phases[0].weeks[2].days.slice(0, 6))).toEqual(titles(plan.phases[0].weeks[2].days.slice(0, 6)));
    expect(swapped.phases.map((phase) => [phase.name, phase.note, phase.weeks.length])).toEqual([['Base', 'Easy.', 3], ['Taper', null, 1]]);
    // The plan it was made from is as it was.
    expect(plan.phases[0].weeks[2].days[6].title).toBe('W3 day 7');
  });
});

describe('restructured', () => {
  const base = { name: 'Base', note: 'Easy.', weeks: 3, from: 0 };
  const taper = { name: 'Taper', note: '', weeks: 1, from: 1 };

  it('loses no week when every Phase keeps its length, whatever it is called', () => {
    const { plan: same, lostWeeks } = restructured(plan, [{ ...base, name: 'Foundation' }, taper]);

    expect(lostWeeks).toBe(0);
    expect(same.phases.map((phase) => [phase.name, phase.weeks.length])).toEqual([['Foundation', 3], ['Taper', 1]]);
    expect(same.phases[0].weeks[2].days).toEqual(plan.phases[0].weeks[2].days);
  });

  it('takes a shortened Phase\'s weeks from its end and counts them as lost', () => {
    const { plan: shorter, lostWeeks } = restructured(plan, [{ ...base, weeks: 1 }, taper]);

    expect(lostWeeks).toBe(2);
    expect(titles(shorter.phases[0].weeks[0].days)).toEqual(titles(plan.phases[0].weeks[0].days));
    expect(shorter.phases[1].weeks[0].days).toEqual(plan.phases[1].weeks[0].days);
  });

  it('fills a lengthened or new Phase with weeks of rest days, and counts a removed Phase as lost', () => {
    const { plan: other, lostWeeks } = restructured(plan, [{ ...base, weeks: 4 }, { name: 'Peak', note: '', weeks: 2, from: null }]);

    // The Taper's one week is gone.
    expect(lostWeeks).toBe(1);
    expect(other.phases.map((phase) => phase.weeks.length)).toEqual([4, 2]);
    const restWeek = Array(7).fill({ kind: 'rest', title: null, note: null, distance: null });
    expect(other.phases[0].weeks[3].days).toEqual(restWeek);
    expect(other.phases[1].weeks.map((w) => w.days)).toEqual([restWeek, restWeek]);
  });
});
