import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { NgxEchartsDirective } from 'ngx-echarts';
import { configurePage, renderPage } from '../../testing/page';
import { RecordDistance } from './record';
import { RecordsPage } from './records-page';

/** A 5K Personal Best improved once: 25:00 in Run 1, then 23:20 in Run 2. */
const records: RecordDistance[] = [
  {
    name: '5K',
    distance: 5000,
    progression: [
      { runId: 1, runName: 'First 5K', date: '2026-03-01T09:00:00', elapsedTime: 1500, timePerKm: 300 },
      { runId: 2, runName: 'Parkrun', date: '2026-09-12T09:00:00', elapsedTime: 1400, timePerKm: 280 },
    ],
    personalBest: { runId: 2, runName: 'Parkrun', date: '2026-09-12T09:00:00', elapsedTime: 1400, timePerKm: 280 },
  },
];

describe('RecordsPage', () => {
  beforeEach(() => configurePage({ routes: [{ path: 'runs/:id', children: [] }] }));

  it('opens the Run that set a Personal Best from its dot, and nothing from the point that carries it to today', async () => {
    // jsdom cannot draw, so the chart is clicked through its event.
    const { fixture } = await renderPage(RecordsPage, { '/api/records': records });

    const chart = fixture.debugElement.query(By.directive(NgxEchartsDirective));
    const router = TestBed.inject(Router);

    chart.triggerEventHandler('chartClick', { dataIndex: 2 });
    await fixture.whenStable();
    expect(router.url).toBe('/');

    chart.triggerEventHandler('chartClick', { dataIndex: 0 });
    await fixture.whenStable();
    expect(router.url).toBe('/runs/1');
  });
});
