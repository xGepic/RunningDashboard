import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NgxEchartsDirective } from 'ngx-echarts';
import { configurePage, failing, renderPage } from '../../testing/page';
import { SyncState, SyncStatus } from '../sync/sync-state';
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
          rested, { kind: 'easy', title: '5 km easy', note: '+ 4 strides', distance: 5000, runId: 7, runName: 'Morning Run', runDistance: 5230, done: true }, rest, rest,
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
    configurePage();
    // jsdom does not scroll.
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** The page with the second marathon and `answer` as its plan; none for a race without one. */
  const render = (answer: TrainingPlan | null = plan, races = [race]) =>
    renderPage(TrainingPlanPage, { '/api/goal-races': races, [planUrl]: answer ?? failing(404) });

  /** The dialog "Edit Training Plan" or "Create Training Plan" opens. */
  async function openDialog(page: Awaited<ReturnType<typeof render>>, button: string): Promise<Element> {
    [...page.element.querySelectorAll<HTMLButtonElement>('button')].find((found) => found.textContent!.trim() === button)!.click();
    await page.fixture.whenStable();
    return page.element.querySelector('dialog[open]')!;
  }

  const row = (element: HTMLElement, week: number) => element.querySelector(`tr[data-week="${week}"]`) as HTMLTableRowElement;
  const cells = (element: HTMLElement, week: number) => [...row(element, week).cells].map((cell) => cell.textContent!.replace(/\s+/g, ' ').trim());

  it('shows each Phase with its weeks day by day, and the distance planned and run', async () => {
    const { element } = await render();

    expect([...element.querySelectorAll('.card-title')].map((title) => title.textContent!.trim())).toEqual(
      ['Planned distance per week', 'Phase 1 · Base', 'Phase 2 · Taper', 'Goal Races']);
    // A cell's parts are elements of their own, so their texts run together here.
    // Monday was rested and Tuesday had its Run, so both are done; the Run stands where Tuesday's "+ 4 strides" was.
    expect(cells(element, 1)).toEqual(['W110 May – 16 May', 'Rest✓', '5 km easyMorning Run5.2 km✓', 'Rest', 'Rest', 'Swimming30–45 min', 'Rest', '14 km Long Run', '19 km', '5.2 km']);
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
    // Only the day with a Run is a link; the others lead nowhere.
    expect([...row(element, 1).querySelectorAll('.day a')].map((day) => day.getAttribute('href'))).toEqual([null, '/runs/7', null, null, null, null, null]);
  });

  it('shows the week of a clicked column', async () => {
    const { element, fixture } = await render();

    fixture.debugElement.query(By.directive(NgxEchartsDirective)).triggerEventHandler('chartClick', { dataIndex: 1 });

    fixture.detectChanges();

    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts).toEqual([row(element, 2)]);
    expect([row(element, 1).classList.contains('shown'), row(element, 2).classList.contains('shown')]).toEqual([false, true]);
  });

  it('swaps two days when one is dragged onto the other, also across weeks', async () => {
    const { element, fixture, http } = await render();
    const day = (week: number, index: number) => row(element, week).querySelectorAll<HTMLAnchorElement>('.day a')[index];

    // Sunday's Long Run of week 1, onto Tuesday's 7 km of week 2.
    day(1, 6).dispatchEvent(new Event('dragstart'));
    const over = new Event('dragover', { cancelable: true });
    day(2, 1).dispatchEvent(over);
    fixture.detectChanges();
    expect([over.defaultPrevented, day(1, 6).classList.contains('dragged'), day(2, 1).classList.contains('drop')]).toEqual([true, true, true]);
    day(2, 1).dispatchEvent(new Event('drop'));

    const request = http.expectOne({ method: 'PUT', url: planUrl });
    const sent = request.request.body as TrainingPlan;
    expect([sent.phases[0].weeks[0].days[6].title, sent.phases[1].weeks[0].days[1].title]).toEqual(['7 km with MP', '14 km Long Run']);
    expect(sent.phases[0].weeks[0].days.slice(0, 6)).toEqual(plan.phases[0].weeks[0].days.slice(0, 6));

    const saved = structuredClone(plan);
    saved.phases[0].weeks[0] = { ...saved.phases[0].weeks[0], plannedDistance: 12000, days: sent.phases[0].weeks[0].days };
    request.flush(saved);
    // With the plan's length the race's Training Block may have changed.
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    // As a real answer is: the same race in a new object. The plan just saved stays, and is not asked for again.
    http.expectOne('/api/goal-races').flush([{ ...race }]);
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    http.expectNone(planUrl);
    expect(cells(element, 1).slice(7, 9)).toEqual(['7 km with MP', '12 km']);
  });

  it('does not let a day be dropped on itself', async () => {
    const { element } = await render();
    const tuesday = row(element, 1).querySelectorAll<HTMLAnchorElement>('.day a')[1];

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

  it('offers to import a plan for a Goal Race without one, and shows the plan in the file once it is saved', async () => {
    const page = await render(null);
    const { element, http } = page;

    expect(element.querySelector('.empty')!.textContent).toContain('Second marathon has no Training Plan yet.');
    expect(element.querySelector('[role=alert]')).toBeNull();
    const dialog = await openDialog(page, 'Create Training Plan');

    // A plan comes from a file: there are no Phases to type and nothing to save.
    expect(dialog.querySelector('fieldset')).toBeNull();
    expect([...dialog.querySelectorAll('.actions .btn')].map((button) => button.textContent!.trim())).toEqual(['Cancel', 'Import from file…']);

    const file = { phases: [{ name: 'Base', note: null, weeks: [{ days: Array(7).fill(rest) }] }] };
    const input = dialog.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [new File([JSON.stringify(file)], 'plan.json')] });
    input.dispatchEvent(new Event('change'));
    await new Promise((resolve) => setTimeout(resolve));

    const request = http.expectOne({ method: 'PUT', url: planUrl });
    expect(request.request.body).toEqual(file);
    request.flush(plan);
    await page.settle();
    expect(element.querySelector('dialog[open]')).toBeNull();
    expect(page.texts('.card-title').slice(1, 3)).toEqual(['Phase 1 · Base', 'Phase 2 · Taper']);
  });

  it('says so when the file is not a Training Plan file, and when the plan in it cannot be saved', async () => {
    const page = await render(null);
    const dialog = await openDialog(page, 'Create Training Plan');
    const pick = async (content: string) => {
      const input = dialog.querySelector<HTMLInputElement>('input[type=file]')!;
      Object.defineProperty(input, 'files', { value: [new File([content], 'plan.json')], configurable: true });
      input.dispatchEvent(new Event('change'));
      await new Promise((resolve) => setTimeout(resolve));
      page.fixture.detectChanges();
    };

    await pick('not a plan');
    expect(page.texts('dialog [role=alert]')).toEqual(['plan.json is not a Training Plan file.']);

    await pick('{}');
    page.http.expectOne({ method: 'PUT', url: planUrl }).flush({ errors: { phases: ['A Training Plan has 1 to 20 Phases.'] } }, { status: 400, statusText: 'Bad Request' });
    await page.settle();
    expect(page.texts('dialog [role=alert]')).toEqual(['A Training Plan has 1 to 20 Phases.']);
    expect(page.element.querySelector('dialog[open]')).not.toBeNull();
  });

  it('takes weeks planned so far away only after asking', async () => {
    const page = await render();
    const dialog = await openDialog(page, 'Edit Training Plan');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    // The Taper, the plan's second Phase, is removed, and with it the Race Week.
    dialog.querySelectorAll<HTMLButtonElement>('.row .danger')[1].click();
    page.fixture.detectChanges();
    const save = async () => {
      dialog.querySelector('form')!.dispatchEvent(new Event('submit'));
      await new Promise((resolve) => setTimeout(resolve));
    };

    await save();
    expect(confirm).toHaveBeenCalledWith('1 of the weeks planned so far are taken away, with what is planned for them. Save anyway?');
    page.http.expectNone({ method: 'PUT', url: planUrl });

    confirm.mockReturnValue(true);
    await save();
    const sent = page.http.expectOne({ method: 'PUT', url: planUrl }).request.body as TrainingPlan;
    expect(sent.phases.map((phase) => [phase.name, phase.weeks.length])).toEqual([['Base', 1]]);
    expect(sent.phases[0].weeks[0].days).toEqual(plan.phases[0].weeks[0].days);
  });

  it('deletes the plan after asking, and then offers to import one', async () => {
    const page = await render();
    const dialog = await openDialog(page, 'Edit Training Plan');
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    [...dialog.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent!.trim() === 'Delete Training Plan')!.click();
    page.http.expectOne({ method: 'DELETE', url: planUrl }).flush(null);
    await page.settle({ [planUrl]: failing(404) });

    expect(page.element.querySelector('dialog[open]')).toBeNull();
    expect(page.texts('.empty')).toEqual(['Second marathon has no Training Plan yet. One is imported from a plan file.']);
  });

  it('tells what kept two swapped days from saving', async () => {
    const page = await render();
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
    const day = (week: number, index: number) => row(page.element, week).querySelectorAll<HTMLAnchorElement>('.day a')[index];

    day(1, 6).dispatchEvent(new Event('dragstart'));
    day(2, 1).dispatchEvent(new Event('dragover', { cancelable: true }));
    day(2, 1).dispatchEvent(new Event('drop'));
    page.http.expectOne({ method: 'PUT', url: planUrl }).flush(null, { status: 500, statusText: 'Server Error' });
    await page.settle();

    expect(alert).toHaveBeenCalledWith('The Training Plan could not be saved.');
    // The plan is as it was.
    expect(cells(page.element, 1)[7]).toBe('14 km Long Run');
  });

  it('loads the Goal Races again with the plan when Runs come in, so a new Race Result shows', async () => {
    const page = await render();
    const before = page.requests.filter((request) => request.url === '/api/goal-races').length;

    // A sync has stored a Run more.
    TestBed.inject(SyncState).status.set({ running: false, importedActivities: 1, lastSyncedAt: '2027-05-12T10:00:00Z' } as SyncStatus);
    await page.settle();

    expect(page.requests.filter((request) => request.url === '/api/goal-races').length).toBe(before + 1);
    expect(page.requestTo(planUrl)).toBe(page.requests.at(-1));
  });
});
