import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import { GoalRace } from './goal-race';
import { PlanDay, TrainingPlan } from './training-plan';
import { TrainingPlanPage } from './training-plan-page';

const race: GoalRace = {
  id: 2, name: 'Second marathon', date: '2027-05-23', distance: 42195, targetTime: 16200, trainingBlockWeeks: 10, trainingPlanLength: 2,
  trainingBlockStart: '2027-05-10', trainingBlockEnd: '2027-05-23', raceResult: null,
};

const rest: PlanDay = { kind: 'rest', title: 'Rest', note: null, distance: null };
/** Monday 10 May, over and without an Activity. */
const rested: PlanDay = { ...rest, done: true };

/** Two weeks on Wed 12 May 2027: the current one of "Base", and the Race Week as "Taper". */
const plan: TrainingPlan = {
  goalRaceId: 2,
  phases: [
    {
      name: 'Base', note: 'Almost everything easy.',
      weeks: [{
        number: 1, start: '2027-05-10', end: '2027-05-16', status: 'current', plannedDistance: 19000, actualDistance: 5200,
        days: [
          rested, { kind: 'easy', title: '5 km easy', note: '+ 4 strides', distance: 5000, runId: 7, done: true }, rest, rest,
          { kind: 'swim', title: null, note: '30–45 min', distance: null }, rest, { kind: 'long', title: '14 km Long Run', note: null, distance: 14000 },
        ],
      }],
    },
    {
      name: 'Taper', note: null,
      weeks: [{
        number: 2, start: '2027-05-17', end: '2027-05-23', status: 'future', plannedDistance: 57195, actualDistance: null,
        days: [
          rest, { kind: 'quality', title: '7 km with MP', note: null, distance: 7000 }, rest, { kind: 'easy', title: '5 km easy', note: null, distance: 5000 },
          rest, { kind: 'easy', title: '3 km easy', note: null, distance: 3000 }, { kind: 'race', title: 'MARATHON', note: null, distance: 42195 },
        ],
      }],
    },
  ],
};

const planUrl = '/api/goal-races/2/training-plan';

describe('TrainingPlanPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 4, 12, 10));
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    // Nor does it scroll.
    Element.prototype.scrollIntoView = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** The page with the second marathon and `answer` as its plan; none for a race without one. */
  async function render(answer: TrainingPlan | null = plan, races = [race]) {
    TestBed.configureTestingModule({
      imports: [TrainingPlanPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideEchartsCore({ echarts: { init: () => new Proxy({}, { get: () => () => undefined }) } })],
    });
    const fixture = TestBed.createComponent(TrainingPlanPage);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    // The sync status comes in first; the page reloads its plan on it, so the page is rendered again before the rest.
    http.expectOne('/api/sync').flush({ running: false, importedActivities: 0, lastSyncedAt: null });
    fixture.detectChanges();
    http.expectOne('/api/settings').flush({ distanceUnit: 'km' });
    http.expectOne('/api/goal-races').flush(races);
    // Not whenStable(): the plan is asked for next, and nothing is stable before that is answered.
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    const request = http.expectOne(planUrl);
    if (answer) request.flush(answer);
    else request.flush(null, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    fixture.detectChanges();
    return { element: fixture.nativeElement as HTMLElement, fixture, http };
  }

  const row = (element: HTMLElement, week: number) => element.querySelector(`tr[data-week="${week}"]`) as HTMLTableRowElement;
  const cells = (element: HTMLElement, week: number) => [...row(element, week).cells].map((cell) => cell.textContent!.replace(/\s+/g, ' ').trim());

  it('shows each Phase with its weeks day by day, and the distance planned and run', async () => {
    const { element } = await render();

    expect([...element.querySelectorAll('.card-title')].map((title) => title.textContent!.trim())).toEqual(
      ['Planned distance per week', 'Phase 1 · Base', 'Phase 2 · Taper', 'Goal Races']);
    // A cell's parts are elements of their own, so their texts run together here.
    // Monday was rested and Tuesday had its Run, so both are done.
    expect(cells(element, 1)).toEqual(['W110 May – 16 May', 'Rest✓', '5 km easy+ 4 strides✓', 'Rest', 'Rest', 'Swimming30–45 min', 'Rest', '14 km Long Run', '19 km', '5.2 km']);
    expect(row(element, 1).getAttribute('aria-current')).toBe('date');
    expect(row(element, 1).querySelector('.kind-long')!.textContent).toContain('14 km Long Run');
    // The Goal Race itself stands apart from the rest of its week, which has not begun.
    expect(cells(element, 2).slice(-2)).toEqual(['15 km + 42.2 km', '–']);
    // The Goal Races stay listed below the plan, each with its way into the form.
    const listed = [...element.querySelector('.races tbody tr')!.querySelectorAll('td')].map((cell) => cell.textContent!.replace(/\s+/g, ' ').trim());
    expect(listed).toEqual(['Second marathon', '23 May 2027', 'Marathon', '4:30:00', '–', '2 weeks, Training Plan', 'Edit']);
    expect(element.querySelector('.subtitle')!.textContent!.replace(/\s+/g, ' ')).toContain('Target Time 4:30:00 · 2 weeks, 10 May – 23 May 2027');
  });

  it('tells how far along the plan and each Phase are, and leads from a done day to its Run', async () => {
    const { element } = await render();

    const texts = (selector: string) => [...element.querySelectorAll(selector)].map((found) => found.textContent!.replace(/\s+/g, ' ').trim());
    // Of the 19 km + 57.2 km planned, and of the 2 + 4 days with a Run.
    expect(texts('.subtitle')[1]).toBe('Week 1 of 2 · 5 km of 76 km run · 1 of 6 Runs done');
    expect(texts('.card-header > .card-sub')).toEqual(['5 km of 19 km run · 1 of 2 Runs done', '0 km of 57 km run · 0 of 4 Runs done']);
    expect([...element.querySelectorAll('a.done')].map((tick) => tick.getAttribute('href'))).toEqual(['/runs/7']);
  });

  it('shows the week of a clicked column', async () => {
    const { element, fixture } = await render();

    fixture.debugElement.query(By.directive(NgxEchartsDirective)).triggerEventHandler('chartClick', { dataIndex: 1 });

    fixture.detectChanges();

    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toEqual([row(element, 2)]);
    expect([row(element, 1).classList.contains('shown'), row(element, 2).classList.contains('shown')]).toEqual([false, true]);
  });

  it('saves the whole plan when a day is changed', async () => {
    const { element, fixture, http } = await render();

    row(element, 1).querySelectorAll<HTMLButtonElement>('.day button')[3].click();
    await fixture.whenStable();
    const dialog = element.querySelector('dialog[open]')!;
    expect(dialog.querySelector('.card-title')!.textContent).toBe('Thursday 13 May 2027');
    const fill = (name: string, value: string) => {
      const input = dialog.querySelector<HTMLInputElement | HTMLSelectElement>(`[formControlName=${name}]`)!;
      input.value = value;
      input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
      fixture.detectChanges();
    };
    fill('kind', 'quality');
    fill('title', '8 km Tempo');
    fill('distance', '8');
    dialog.querySelector('form')!.dispatchEvent(new Event('submit'));

    const request = http.expectOne({ method: 'PUT', url: planUrl });
    const sent = request.request.body as TrainingPlan;
    expect(sent.phases[0].weeks[0].days[3]).toEqual({ kind: 'quality', title: '8 km Tempo', note: null, distance: 8000 });
    expect(sent.phases[0].weeks[0].days[6]).toEqual(plan.phases[0].weeks[0].days[6]);
    expect(sent.phases[1].weeks[0].days).toEqual(plan.phases[1].weeks[0].days);

    const saved = structuredClone(plan);
    saved.phases[0].weeks[0] = { ...saved.phases[0].weeks[0], plannedDistance: 27000, days: sent.phases[0].weeks[0].days };
    request.flush(saved);
    // With the plan's length the race's Training Block may have changed.
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    // As a real answer is: the same race in a new object. The plan just saved stays, and is not asked for again.
    http.expectOne('/api/goal-races').flush([{ ...race }]);
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    http.expectNone(planUrl);
    expect(element.querySelector('dialog[open]')).toBeNull();
    expect(cells(element, 1)[4]).toBe('8 km Tempo');
    expect(cells(element, 1)[8]).toBe('27 km');
  });

  it('swaps two days when one is dragged onto the other, also across weeks', async () => {
    const { element, fixture, http } = await render();
    const day = (week: number, index: number) => row(element, week).querySelectorAll<HTMLButtonElement>('.day button')[index];

    // Sunday's Long Run of week 1, onto Tuesday's 7 km of week 2.
    day(1, 6).dispatchEvent(new Event('dragstart'));
    const over = new Event('dragover', { cancelable: true });
    day(2, 1).dispatchEvent(over);
    fixture.detectChanges();
    expect([over.defaultPrevented, day(1, 6).classList.contains('dragged'), day(2, 1).classList.contains('drop')]).toEqual([true, true, true]);
    day(2, 1).dispatchEvent(new Event('drop'));

    const sent = http.expectOne({ method: 'PUT', url: planUrl }).request.body as TrainingPlan;
    expect([sent.phases[0].weeks[0].days[6].title, sent.phases[1].weeks[0].days[1].title]).toEqual(['7 km with MP', '14 km Long Run']);
    expect(sent.phases[0].weeks[0].days.slice(0, 6)).toEqual(plan.phases[0].weeks[0].days.slice(0, 6));
  });

  it('does not let a day be dropped on itself', async () => {
    const { element } = await render();
    const tuesday = row(element, 1).querySelectorAll<HTMLButtonElement>('.day button')[1];

    tuesday.dispatchEvent(new Event('dragstart'));
    const over = new Event('dragover', { cancelable: true });
    tuesday.dispatchEvent(over);

    expect(over.defaultPrevented).toBe(false);
  });

  it('keeps the Training Block as long as the plan when the race is edited', async () => {
    const { element, fixture, http } = await render();

    element.querySelector<HTMLButtonElement>('.races .row-action button')!.click();
    await fixture.whenStable();
    const dialog = element.querySelector('dialog[open]')!;
    const weeks = dialog.querySelector<HTMLInputElement>('[formControlName=trainingBlockWeeks]')!;
    // The race was entered with 10 weeks; its plan is 2 weeks long.
    expect([weeks.disabled, weeks.value]).toEqual([true, '2']);
    dialog.querySelector('form')!.dispatchEvent(new Event('submit'));

    expect(http.expectOne({ method: 'PUT', url: '/api/goal-races/2' }).request.body.trainingBlockWeeks).toBe(2);
  });

  it('shows the plan of an earlier Goal Race picked from the list', async () => {
    const first: GoalRace = { ...race, id: 1, name: 'First marathon', date: '2026-04-19', trainingBlockStart: '2026-04-06', trainingBlockEnd: '2026-04-19' };
    const { element, fixture, http } = await render(plan, [race, first]);

    const rows = [...element.querySelectorAll('.races tbody tr')];
    // Only the race whose plan is not the one on the page offers its own.
    expect(rows.map((listed) => [...listed.querySelectorAll('.row-action button')].map((button) => button.textContent!.trim()))).toEqual([['Edit'], ['Show plan', 'Edit']]);
    rows[1].querySelector<HTMLButtonElement>('.row-action button')!.click();
    fixture.detectChanges();
    http.expectOne('/api/goal-races/1/training-plan').flush({ ...plan, goalRaceId: 1, phases: [plan.phases[0]] });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelector('h1')!.textContent).toBe('First marathon');
    expect([...element.querySelectorAll('.card-title')].map((title) => title.textContent!.trim())).toEqual(
      ['Planned distance per week', 'Phase 1 · Base', 'Goal Races']);
  });

  it('offers to create a plan for a Goal Race without one, a Phase as long as its Training Block', async () => {
    const { element, fixture, http } = await render(null);

    expect(element.querySelector('.empty')!.textContent).toContain('Second marathon has no Training Plan yet.');
    expect(element.querySelector('[role=alert]')).toBeNull();
    [...element.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent!.trim() === 'Create Training Plan')!.click();
    await fixture.whenStable();
    const dialog = element.querySelector('dialog[open]')!;
    dialog.querySelector('form')!.dispatchEvent(new Event('submit'));

    const sent = http.expectOne({ method: 'PUT', url: planUrl }).request.body as TrainingPlan;
    expect(sent.phases.map((phase) => [phase.name, phase.weeks.length])).toEqual([['Phase 1', 10]]);
    expect(sent.phases[0].weeks[0].days).toEqual(Array(7).fill({ kind: 'rest', title: null, note: null, distance: null }));
  });
});
