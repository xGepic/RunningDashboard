import { By } from '@angular/platform-browser';
import { NgxEchartsDirective } from 'ngx-echarts';
import { configurePage, renderPage } from '../../testing/page';
import { Overview } from '../overview/overview';
import { StatisticsPage } from './statistics-page';

/** Friday 9 Oct 2026: a Run and a Ride this week, and a Yearly Goal. */
const year = { runs: 1, distance: 10000, movingTime: 3600, elevationGain: 0 };

const overview: Overview = {
  totals: year,
  years: [{ year: 2026, runs: 1, distance: 10000, movingTime: 3600, elevationGain: 0 }],
  weeks: [{ start: '2026-10-05', distance: 10000 }],
  yearlyGoal: { year: 2026, distance: 2_000_000 },
  streak: { current: 1, start: '2026-10-05', thisWeekHasRun: true, longest: { weeks: 1, start: '2026-10-05', end: '2026-10-11' }, recentWeeks: [{ start: '2026-10-05', hasRun: true }] },
  trainingTime: [{ start: '2026-10-05', runs: 3600, rides: 7200, swims: 0 }],
  onThisDay: null,
  current: { week: year, month: year, year },
  recentActivities: [],
};

interface ChartOptions {
  series: { name: string }[];
}

describe('StatisticsPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 9, 18));
    configurePage();
  });

  afterEach(() => vi.useRealTimers());

  async function render(changes: Partial<Overview> = {}) {
    const { element, fixture } = await renderPage(StatisticsPage, { '/api/overview': { ...overview, ...changes } });
    // The charts' options stand in for what jsdom cannot draw.
    const trainingTimeChart = () =>
      fixture.debugElement.queryAll(By.directive(NgxEchartsDirective)).map((chart) => chart.injector.get(NgxEchartsDirective).options() as unknown as ChartOptions)[1];
    return { element, trainingTimeChart };
  }

  it('shows the all-time totals, each year and the Training Time chart', async () => {
    const { element, trainingTimeChart } = await render();

    expect([...element.querySelectorAll('.kpi-label')].map((label) => label.textContent!.trim())).toEqual(['Runs', 'Distance', 'Moving Time', 'Elevation gain']);
    expect(element.querySelector('.years tbody tr')!.textContent).toContain('2026');
    // Each chart's year stands between its arrows; with one year there is nowhere to step.
    expect([...element.querySelectorAll('.period-nav .year')].map((year) => year.textContent)).toEqual(['2026', '2026']);
    expect([...element.querySelectorAll<HTMLButtonElement>('.period-nav .step')].every((step) => step.disabled)).toBe(true);
    expect(trainingTimeChart().series.map((series) => series.name)).toEqual(['Runs', 'Rides', 'Swims']);
    // The goals and the Streak are the Overview's.
    expect(element.querySelector('.goal-row')).toBeNull();
  });
});
