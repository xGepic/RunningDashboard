import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { configurePage, renderPage } from '../../testing/page';
import { Shoe } from './shoe';
import { ShoesPage } from './shoes-page';

const shoe = (id: string, name: string, distance: number, recentDistance = 0): Shoe => ({ id, name, distance, retired: false, current: false, runs: 10, lastRun: '2026-10-06T20:35:26', recentDistance });

describe('ShoesPage', () => {
  afterEach(() => vi.useRealTimers());

  async function render(shoeMaximumDistance: number, shoes: Shoe[]) {
    configurePage();
    const { element, fixture } = await renderPage(ShoesPage, { '/api/settings': { distanceUnit: 'km', shoeMaximumDistance }, '/api/shoes': shoes });
    /** Each Shoe's wear as "Maximum Distance …: note (status)". */
    const wear = [...element.querySelectorAll('.max')].map((max) => {
      const note = max.querySelector('.note')!;
      const status = note.classList.contains('over') ? 'over' : note.classList.contains('near') ? 'near' : 'ok';
      return `${max.querySelector('.share-label span')!.textContent!.trim()}: ${note.textContent!.trim()} (${status})`;
    });
    return { element, wear, fixture };
  }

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

  describe('keeping the Shoes', () => {
    const shoes = [{ ...shoe('g1', 'Pegasus', 460_000), current: true }, shoe('g2', 'Vaporfly', 120_000), { ...shoe('g3', 'Ghost', 730_000), retired: true }];
    const action = (card: Element, text: string) => [...card.querySelectorAll<HTMLButtonElement>('.actions button')].find((b) => b.textContent!.trim() === text);
    const badges = (element: HTMLElement) => [...element.querySelectorAll('.shoe')].map((card) => card.querySelector('.badge')?.textContent?.trim() ?? null);

    it('marks the current Shoe and the retired ones, and offers what can be done with each', async () => {
      const { element } = await render(700_000, shoes);

      expect(badges(element)).toEqual(['Current', null, 'Retired']);
      expect([...element.querySelectorAll('.shoe')].map((card) => [...card.querySelectorAll('.actions button')].map((b) => b.textContent!.trim()))).toEqual([
        ['Rename', 'Retire'],
        ['Use for new Runs', 'Rename', 'Retire'],
        ['Rename', 'Bring back'],
      ]);
    });

    it('adds a Shoe by its name, and shows it', async () => {
      const { element, fixture } = await render(700_000, shoes);
      const http = TestBed.inject(HttpTestingController);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      const name = element.querySelector<HTMLInputElement>('.add input')!;
      name.value = ' Novablast ';
      name.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      element.querySelector<HTMLFormElement>('.add')!.dispatchEvent(new Event('submit'));
      const post = http.expectOne((r) => r.method === 'POST' && r.url === '/api/shoes');
      expect(post.request.body).toEqual({ name: 'Novablast' });
      post.flush({ id: 's4' });
      fixture.detectChanges();
      http.expectOne('/api/shoes').flush([...shoes, shoe('s4', 'Novablast', 0)]);
      await fixture.whenStable();
      fixture.detectChanges();

      expect(element.querySelectorAll('.shoe').length).toBe(4);
      expect(name.value).toBe('');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('makes another Shoe the current one, retires one and renames one, without opening its Runs', async () => {
      const { element, fixture } = await render(700_000, shoes);
      const http = TestBed.inject(HttpTestingController);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const cards = () => [...element.querySelectorAll('.shoe')];
      const saved = async (method: string, url: string) => {
        const request = http.expectOne((r) => r.method === method && r.url === url);
        request.flush(null);
        fixture.detectChanges();
        http.expectOne('/api/shoes').flush(shoes);
        await fixture.whenStable();
        fixture.detectChanges();
        return request.request.body;
      };

      action(cards()[1], 'Use for new Runs')!.click();
      expect(await saved('PATCH', '/api/settings')).toEqual({ currentShoeId: 'g2' });

      action(cards()[0], 'Retire')!.click();
      expect(await saved('PATCH', '/api/shoes/g1')).toEqual({ retired: true });

      action(cards()[2], 'Rename')!.click();
      fixture.detectChanges();
      const name = cards()[2].querySelector<HTMLInputElement>('.rename input')!;
      expect(name.value).toBe('Ghost');
      name.value = 'Ghost 16';
      cards()[2].querySelector<HTMLFormElement>('.rename')!.dispatchEvent(new Event('submit'));
      expect(await saved('PATCH', '/api/shoes/g3')).toEqual({ name: 'Ghost 16' });
      expect(cards()[2].querySelector('.rename')).toBeNull();

      expect(navigate).not.toHaveBeenCalled();
    });

    it('says why a Shoe could not be saved', async () => {
      const { element, fixture } = await render(700_000, shoes);

      action(element.querySelectorAll('.shoe')[1], 'Retire')!.click();
      TestBed.inject(HttpTestingController).expectOne((r) => r.method === 'PATCH').flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(element.querySelector('[role="alert"]')!.textContent).toContain('The Shoe could not be saved.');
    });
  });
});
