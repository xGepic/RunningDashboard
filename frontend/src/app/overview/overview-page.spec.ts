import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import { Freshness } from '../fitness/freshness';
import { GoalRace } from '../goal-races/goal-race';
import { PlanDay, TrainingPlan } from '../goal-races/training-plan';
import { Overview } from './overview';
import { OverviewPage } from './overview-page';

/** Friday 9 Oct 2026: a Run and a Ride this week, a 7-hour Weekly Time Goal and a Yearly Goal. */
const overview: Overview = {
  totals: { runs: 3, distance: 30000, movingTime: 10800, elevationGain: 0 },
  years: [{ year: 2026, runs: 3, distance: 30000, movingTime: 10800, elevationGain: 0 }],
  weeks: [{ start: '2026-09-28', distance: 12000 }, { start: '2026-10-05', distance: 10000 }],
  yearlyGoal: { year: 2026, distance: 2_000_000 },
  weeklyTimeGoal: { time: 7 * 3600 },
  streak: { current: 1, start: '2026-10-05', thisWeekHasRun: true, longest: { weeks: 1, start: '2026-10-05', end: '2026-10-11' }, recentWeeks: [{ start: '2026-10-05', hasRun: true }] },
  trainingTime: [{ start: '2026-10-05', runs: 3600, rides: 7200, swims: 0 }],
  thisWeek: { start: '2026-10-05', runs: 3600, rides: 7200, swims: 0 },
  onThisDay: null,
  current: {
    week: { runs: 1, distance: 10000, movingTime: 3600, elevationGain: 0 },
    month: { runs: 2, distance: 22000, movingTime: 7800, elevationGain: 0 },
    year: { runs: 3, distance: 30000, movingTime: 10800, elevationGain: 0 },
  },
  recentRuns: [
    { id: 3, name: 'Tempo by the river', startLocal: '2026-10-06T18:00:00', distance: 10000, movingTime: 3600 },
    { id: 2, name: 'Easy loop', startLocal: '2026-10-02T07:00:00', distance: 12000, movingTime: 4200 },
  ],
};

const race: GoalRace = {
  id: 2, name: 'Second marathon', date: '2026-10-18', distance: 42195, targetTime: 16200, trainingBlockWeeks: 2, trainingPlanLength: 2,
  trainingBlockStart: '2026-10-05', trainingBlockEnd: '2026-10-18', raceResult: null,
};

const rest: PlanDay = { kind: 'rest', title: null, note: null, distance: null };

/** Two weeks; Friday 9 Oct 2026 is the fifth day of the first. */
const plan: TrainingPlan = {
  goalRaceId: 2,
  paceZones: [],
  phases: [{
    name: 'Taper', note: null,
    weeks: [
      {
        number: 1, start: '2026-10-05', end: '2026-10-11', status: 'current', plannedDistance: 40000, actualDistance: 10000,
        days: [
          rest, { kind: 'quality', title: '10 km Tempo', note: null, distance: 10000 }, rest, { kind: 'easy', title: '8 km easy', note: null, distance: 8000 },
          { kind: 'easy', title: '6 km easy', note: '+ 4 strides', distance: 6000 }, { kind: 'swim', title: null, note: '30 min', distance: null },
          { kind: 'long', title: '16 km Long Run', note: null, distance: 16000 },
        ],
      },
      {
        number: 2, start: '2026-10-12', end: '2026-10-18', status: 'future', plannedDistance: 47195, actualDistance: null,
        days: [rest, { kind: 'easy', title: '5 km easy', note: null, distance: 5000 }, rest, rest, rest, rest, { kind: 'race', title: 'MARATHON', note: null, distance: 42195 }],
      },
    ],
  }],
};

/** Seven weeks of days, so Fitness and Fatigue have settled. */
const freshness: Freshness = {
  days: Array.from({ length: 49 }, (_, i) => ({ date: `2026-${i < 21 ? '08' : i < 40 ? '09' : '10'}-${String(((i + 21) % 31) + 1).padStart(2, '0')}`, load: 40, fitness: 30.4, fatigue: 35.6, form: -5.2, runId: null, runName: null })),
  races: [],
};

interface ChartOptions {
  series: { data: (number | null)[]; itemStyle: { borderType?: string } }[];
}

describe('OverviewPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 9, 18));
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    TestBed.configureTestingModule({
      imports: [OverviewPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        // jsdom cannot draw; the tests read the chart's options instead.
        provideEchartsCore({ echarts: { init: () => new Proxy({}, { get: () => () => undefined }) } }),
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** The page with `races` as the Goal Races, and `answer` as the plan of an upcoming one; none for a race without a plan. */
  async function render(
    { settings = {}, changes = {}, races = [race], answer = plan }:
    { settings?: { showYearlyGoal?: boolean; showWeeklyTimeGoal?: boolean }; changes?: Partial<Overview>; races?: GoalRace[]; answer?: TrainingPlan | null } = {},
  ) {
    const fixture = TestBed.createComponent(OverviewPage);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    for (const request of http.match('/api/settings')) request.flush({ distanceUnit: 'km', ...settings });
    for (const request of http.match('/api/sync')) request.flush({ running: false, importedActivities: 0, lastSyncedAt: null });
    for (const request of http.match('/api/breaks')) request.flush([]);
    fixture.detectChanges();
    // Every request of the page, those a reload on the sync status repeated included.
    for (const request of http.match('/api/overview')) if (!request.cancelled) request.flush({ ...overview, ...changes });
    for (const request of http.match('/api/fitness/freshness')) if (!request.cancelled) request.flush(freshness);
    for (const request of http.match('/api/goal-races')) request.flush(races);
    // The plan is asked for once the races are there.
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    for (const request of http.match('/api/goal-races/2/training-plan')) {
      if (answer) request.flush(answer);
      else request.flush(null, { status: 404, statusText: 'Not Found' });
    }
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const text = (selector: string) => [...element.querySelectorAll(selector)].map((e) => e.textContent!.replace(/\s+/g, ' ').trim());
    const chart = () => fixture.debugElement.query(By.directive(NgxEchartsDirective)).injector.get(NgxEchartsDirective).options() as unknown as ChartOptions;
    return { element, text, chart };
  }

  it("shows today's Plan Day with tomorrow's, the plan's week, and the distance planned and run", async () => {
    const { element, text } = await render();

    const card = element.querySelector('app-plan-today-card')!;
    expect(text('app-plan-today-card .today > *')).toEqual(['Today · Fri 9 Oct', '6 km easy', '+ 4 strides', 'Tomorrow Swimming · 30 min']);
    expect(card.querySelector('.today')!.classList).toContain('kind-easy');
    expect(text('app-plan-today-card .side p')).toEqual(['Week 1 of 2 · Taper', '10.0 km of 40 km planned', 'Second marathon · 9 days until race day · Target Time 4:30:00']);
    expect(card.querySelector<HTMLElement>('.track span')!.style.width).toBe('25%');
    expect(text('app-plan-today-card .week li')).toEqual(['MonRest', 'Tue10 km Tempo', 'WedRest', 'Thu8 km easy', 'Fri6 km easy', 'SatSwimming', 'Sun16 km Long Run']);
    expect([...card.querySelectorAll('.week li')].map((day) => day.getAttribute('aria-current'))).toEqual([null, null, null, null, 'date', null, null]);
    expect(element.querySelector('h1')!.textContent).toBe('Friday 9 October 2026');
  });

  it('says when a plan starts that has not begun, with its first week', async () => {
    const later: TrainingPlan = { ...plan, phases: [{ ...plan.phases[0], weeks: [{ ...plan.phases[0].weeks[1], number: 1, start: '2026-10-12', end: '2026-10-18' }] }] };
    const { element, text } = await render({ answer: later });

    expect(text('app-plan-today-card .today > *')).toEqual(['Training Plan', 'Starts in 3 days', 'Monday 12 October 2026']);
    expect(text('app-plan-today-card .distance')).toEqual(['47 km Planned']);
    expect(element.querySelector('app-plan-today-card [aria-current]')).toBeNull();
  });

  it('offers to create a plan for an upcoming Goal Race without one, and shows no plan without such a race', async () => {
    const without = await render({ answer: null });
    expect(without.text('app-plan-today-card h2, app-plan-today-card .btn')).toEqual(['Second marathon', 'Create Training Plan']);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [OverviewPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideEchartsCore({ echarts: { init: () => new Proxy({}, { get: () => () => undefined }) } })],
    });
    const past = await render({ races: [{ ...race, date: '2026-04-19' }] });
    expect(past.element.querySelector('app-plan-today-card')).toBeNull();
  });

  it('shows this week, month and year, the last weeks with the plan outlined, the latest Runs and the Form of today', async () => {
    const { element, text, chart } = await render();

    expect(text('.number-card')).toEqual([
      'This week5 Oct – 11 Oct10.0kmRuns1Moving Time1h 00m',
      'This monthOctober22.0kmRuns2Moving Time2h 10m',
      'This year202630.0kmRuns3Moving Time3h 00m',
    ]);
    // The week the plan covers has its 40 km as a dashed outline behind its column.
    expect(chart().series.map((series) => series.data)).toEqual([[12, 10], [null, 40]]);
    expect(chart().series[1].itemStyle.borderType).toBe('dashed');
    expect(text('.runs tbody tr:first-child td')).toEqual(['Tue 6 Oct', 'Tempo by the river', '10.0 km', '6:00 /km', '1:00:00']);
    expect([...element.querySelectorAll('.runs a')].map((a) => a.getAttribute('href'))).toEqual(['/runs/3', '/runs/2']);
    expect(text('.form-today .stat')).toEqual(['Fitness30', 'Fatigue36', 'Form−5']);
    expect(element.querySelector('.form-today .phase')!.textContent).not.toBe('');
  });

  it('shows both goals with the Streak', async () => {
    const { element } = await render();

    expect(element.querySelector('app-yearly-goal-card')).not.toBeNull();
    expect(element.querySelector('app-weekly-time-goal-card')).not.toBeNull();
    expect(element.querySelector('app-streak-card')).not.toBeNull();
    expect(element.querySelector('.goal-row')!.classList).toContain('cards-3');
  });

  it('leaves out the goals Settings hide, each on its own', async () => {
    const { element } = await render({ settings: { showYearlyGoal: false } });

    expect(element.querySelector('app-yearly-goal-card')).toBeNull();
    expect(element.querySelector('app-weekly-time-goal-card')).not.toBeNull();
    expect(element.querySelector('.goal-row')!.classList).toContain('cards-2');
  });

  it("shows today's date a year ago: its distance, Runs, Pace and Moving Time", async () => {
    const { element } = await render({
      changes: {
        onThisDay: {
          day: '2025-10-09',
          runs: [
            { id: 2, name: 'Half marathon', startLocal: '2025-10-09T17:00:00', distance: 21_097, movingTime: 7200 },
            { id: 1, name: 'Lakeside loop', startLocal: '2025-10-09T07:30:00', distance: 12_000, movingTime: 3600 },
          ],
        },
      },
    });

    const card = element.querySelector('app-on-this-day-card')!;
    const text = (selector: string) => [...card.querySelectorAll(selector)].map((e) => e.textContent!.replace(/\s+/g, ' ').trim());
    expect(text('.card-sub')).toEqual(['9 Oct 2025, a year ago']);
    expect(text('.distance .value, .distance .unit')).toEqual(['33.1', 'km']);
    expect(text('.runs li')).toEqual(['Half marathon21.1 km', 'Lakeside loop12.0 km']);
    expect(text('.stat .value')).toEqual(['5:26 /km', '3:00:00']);
    expect([...element.querySelectorAll('app-on-this-day-card a')].map((a) => a.getAttribute('href'))).toEqual(['/runs/2', '/runs/1']);
    expect(element.querySelector('.goal-row')!.classList).toContain('cards-4');
  });
});
