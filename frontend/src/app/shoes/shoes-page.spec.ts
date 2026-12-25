import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import { Shoe } from './shoe';
import { ShoesPage } from './shoes-page';

const shoe = (id: string, name: string, distance: number, recentDistance = 0): Shoe => ({ id, name, distance, retired: false, runs: 10, lastRun: '2026-10-06T20:35:26', recentDistance });

describe('ShoesPage', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function render(shoeMaximumDistance: number, shoes: Shoe[]) {
    // The charts resize with their card; jsdom has no ResizeObserver.
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    TestBed.configureTestingModule({
      imports: [ShoesPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        // jsdom cannot draw; the tests read the charts' options instead.
        provideEchartsCore({ echarts: { init: () => new Proxy({}, { get: () => () => undefined }) } }),
      ],
    });
    const fixture = TestBed.createComponent(ShoesPage);
    const http = TestBed.inject(HttpTestingController);
    // The sync status first: once the page shows, a change to it would load the Shoes again.
    http.expectOne('/api/sync').flush({ running: false, importedActivities: 0, lastSyncedAt: null });
    fixture.detectChanges();
    http.expectOne('/api/settings').flush({ distanceUnit: 'km', shoeMaximumDistance });
    http.expectOne('/api/shoes').flush(shoes);
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    /** Each Shoe's wear as "Maximum Distance …: note (status)". */
    const wear = [...element.querySelectorAll('.max')].map((max) => {
      const note = max.querySelector('.note')!;
      const status = note.classList.contains('over') ? 'over' : note.classList.contains('near') ? 'near' : 'ok';
      return `${max.querySelector('.share-label span')!.textContent!.trim()}: ${note.textContent!.trim()} (${status})`;
    });
    return { element, wear, fixture };
  }

  it('compares the Shoes in a column chart each for distance, Runs and average per Run', async () => {
    const { element, fixture } = await render(700_000, [shoe('g1', 'Pegasus', 460_000), shoe('g2', 'ASICS Novablast 4', 120_000)]);

    type Options = { xAxis: { data: string[] }; series: { data: { value: number }[]; label: { formatter: (point: { dataIndex: number }) => string } }[] };
    const charts = fixture.debugElement.queryAll(By.directive(NgxEchartsDirective)).map((chart) => chart.injector.get(NgxEchartsDirective).options() as Options);
    expect([...element.querySelectorAll('.metric figcaption')].map((caption) => caption.textContent!.trim())).toEqual(['Distance · km', 'Runs', 'Avg per Run · km']);
    expect(charts.map((chart) => chart.xAxis.data)).toEqual(Array(3).fill(['Pegasus', 'ASICS\nNovablast 4']));
    expect(charts.map((chart) => chart.series[0].data.map((column) => column.value))).toEqual([[460, 120], [10, 10], [46, 12]]);
    expect(charts.map((chart) => chart.series[0].label.formatter({ dataIndex: 0 }))).toEqual(['460.0', '10', '46.0']);
  });

  it('has nothing to compare with a single Shoe', async () => {
    const { element } = await render(700_000, [shoe('g1', 'Pegasus', 460_000)]);

    expect(element.querySelector('.compare')).toBeNull();
  });

  it('measures each Shoe against the Maximum Distance from Settings', async () => {
    const { wear } = await render(500_000, [shoe('g1', 'Pegasus', 460_000), shoe('g2', 'Vaporfly', 120_000), shoe('g3', 'Ghost', 530_000)]);

    expect(wear).toEqual([
      'Maximum Distance 500 km: 40 km left (near)',
      'Maximum Distance 500 km: 380 km left (ok)',
      'Maximum Distance 500 km: 30 km over (over)',
    ]);
  });

  it('dates when each Shoe reaches the Maximum Distance at the distance of its last 5 weeks', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 2, 18));
    // 122.5 km in 5 weeks is 3.5 km a day, so the 240 km left take 69 days: 10 Jan 2027.
    const { element } = await render(700_000, [shoe('g1', 'Pegasus', 460_000, 122_500), shoe('g2', 'Vaporfly', 120_000), shoe('g3', 'Ghost', 730_000, 50_000)]);

    expect([...element.querySelectorAll('.shoe')].map((card) => card.querySelector('.due')?.textContent?.trim() ?? null)).toEqual([
      'Due around Jan 2027 · 24.5 km/week lately',
      'No Runs in the last 5 weeks',
      null,
    ]);
  });

  it("opens a Shoe's Runs from its name or anywhere on its card", async () => {
    const { element } = await render(700_000, [shoe('g1', 'Pegasus', 460_000), shoe('g2', 'Vaporfly', 120_000)]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    const names = [...element.querySelectorAll<HTMLAnchorElement>('.shoe h2 a')];
    expect(names.map((a) => a.getAttribute('href'))).toEqual(['/runs?shoe=g1', '/runs?shoe=g2']);
    element.querySelectorAll<HTMLElement>('.shoe .distance')[1].click();
    expect(navigate).toHaveBeenCalledWith(['/runs'], { queryParams: { shoe: 'g2' } });
  });
});
