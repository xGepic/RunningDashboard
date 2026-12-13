import { blockStart, blockTimeline } from './training-block';

describe('blockStart', () => {
  it('counts back from the Monday of the race week, which is the last of the block', () => {
    // Sun 26 Apr 2026: its week starts Mon 20 Apr; 3 weeks start two Mondays earlier.
    expect(blockStart(new Date(2026, 3, 26), 3)).toEqual(new Date(2026, 3, 6));
    expect(blockStart(new Date(2026, 3, 20), 1)).toEqual(new Date(2026, 3, 20));
  });
});

describe('blockTimeline', () => {
  const start = new Date(2026, 3, 6);
  const race = new Date(2026, 3, 26);

  it('has a week per Monday up to the race week, which is always the race', () => {
    const { weeks } = blockTimeline(start, race, new Date(2026, 3, 14));

    expect(weeks.map((w) => [w.number, w.monday.getDate(), w.state])).toEqual([
      [1, 6, 'done'],
      [2, 13, 'current'],
      [3, 20, 'race'],
    ]);
    expect(weeks[0].alpha).toBeLessThan(weeks[2].alpha);
  });

  it('counts the race week as the current week, and none before the block or after it', () => {
    expect(blockTimeline(start, race, new Date(2026, 3, 26)).currentWeek).toBe(3);
    expect(blockTimeline(start, race, new Date(2026, 3, 6)).currentWeek).toBe(1);
    expect(blockTimeline(start, race, new Date(2026, 3, 5)).currentWeek).toBeNull();
    expect(blockTimeline(start, race, new Date(2026, 3, 27)).currentWeek).toBeNull();
  });

  it('has every week upcoming before the block starts', () => {
    const { weeks } = blockTimeline(start, race, new Date(2026, 2, 1));

    expect(weeks.map((w) => w.state)).toEqual(['upcoming', 'upcoming', 'race']);
  });
});
