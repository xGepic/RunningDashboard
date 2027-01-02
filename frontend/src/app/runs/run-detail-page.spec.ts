import { configurePage, openPage } from '../../testing/page';
import { Shoe } from '../shoes/shoe';
import { RunDetail } from './run';
import { RunDetailPage } from './run-detail-page';

const run: RunDetail = {
  id: 7, name: 'Evening Run', sportType: 'Run', startLocal: '2026-10-06T20:35:26', distance: 5080, movingTime: 2096, pace: 412.6,
  shoeName: 'Ghost', elapsedTime: 2150, elevationGain: 12.4, trainingLoad: 87.6, averageHeartRate: 151.4,
  garminUrl: 'https://connect.garmin.com/app/activity/7', shoeId: 'g3', detail: 'pending', route: null, bestEfforts: [], splits: [],
  mileSplits: [], fitness: null,
};

const shoe = (id: string, name: string, retired = false): Shoe => ({ id, name, distance: 0, retired, current: false, runs: 0, lastRun: null, recentDistance: 0 });

describe('RunDetailPage', () => {
  async function open() {
    configurePage({ routes: [{ path: 'runs/:id', component: RunDetailPage }] });
    return openPage('/runs/7', {
      '/api/runs/7': run,
      '/api/runs/7/temperature': { temperature: null },
      '/api/shoes': [shoe('g1', 'Pegasus'), shoe('g2', 'Vaporfly', true), shoe('g3', 'Ghost', true)],
    });
  }
  const options = (select: HTMLSelectElement) => [...select.options].map((option) => option.textContent!.trim());

  it('shows the Training Load whole and leads to the Run on Garmin Connect', async () => {
    const { element, texts } = await open();

    expect(texts('.summary > div')).toContain('Training Load88');
    expect(element.querySelector<HTMLAnchorElement>('.page-header a')!.href).toBe('https://connect.garmin.com/app/activity/7');
  });

  it('offers the Shoes that are not retired, and the one the Run was run in', async () => {
    const { element } = await open();

    const select = element.querySelector<HTMLSelectElement>('.shoe select')!;
    expect(options(select)).toEqual(['–', 'Pegasus', 'Ghost']);
    expect(select.selectedOptions[0].textContent).toBe('Ghost');
  });

  it('saves another Shoe, or none, and says when that failed', async () => {
    const { element, http, harness } = await open();
    const select = element.querySelector<HTMLSelectElement>('.shoe select')!;
    const choose = (shoeId: string) => {
      select.value = shoeId;
      select.dispatchEvent(new Event('change'));
      return http.expectOne((r) => r.method === 'PUT' && r.url === '/api/runs/7/shoe');
    };

    const pegasus = choose('g1');
    expect(pegasus.request.body).toEqual({ shoeId: 'g1' });
    pegasus.flush(null);

    const none = choose('');
    expect(none.request.body).toEqual({ shoeId: null });
    none.flush(null, { status: 500, statusText: 'Server Error' });
    harness.detectChanges();

    expect(element.querySelector('.shoe [role="alert"]')!.textContent).toContain('The Shoe could not be saved.');
  });
});
