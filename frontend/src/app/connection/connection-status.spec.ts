import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConnectionStatus } from './connection-status';

describe('ConnectionStatus', () => {
  async function render() {
    TestBed.configureTestingModule({
      imports: [ConnectionStatus],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const fixture = TestBed.createComponent(ConnectionStatus);
    fixture.detectChanges();
    return { fixture, http: TestBed.inject(HttpTestingController) };
  }

  async function answerConnection(body: object): Promise<HTMLElement> {
    const { fixture, http } = await render();
    http.expectOne('/api/connection').flush(body);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('leads to the Settings page to connect Garmin while there is no API key', async () => {
    const element = await answerConnection({ connected: false, inConfiguration: false, connectedAt: null, athleteName: null });

    const link = element.querySelector('a');
    expect(link?.textContent).toContain('Connect Garmin');
    expect(link?.getAttribute('href')).toBe('/settings');
  });

  it('shows who is connected, with their initials', async () => {
    const element = await answerConnection({ connected: true, inConfiguration: false, connectedAt: '2026-10-09T18:00:00+00:00', athleteName: 'Stefan Simanek' });

    expect(element.textContent).toContain('Connected as Stefan Simanek');
    expect(element.querySelector('.avatar')?.textContent).toBe('SS');
    expect(element.querySelector('a')).toBeNull();
  });

  it("says that Garmin is connected before the first Run brings the Athlete's name", async () => {
    const element = await answerConnection({ connected: true, inConfiguration: true, connectedAt: null, athleteName: null });

    expect(element.textContent).toContain('Garmin connected');
    expect(element.querySelector('.avatar')).toBeNull();
  });

  it('says so when the backend cannot be reached', async () => {
    const { fixture, http } = await render();

    http.expectOne('/api/connection').flush('down', { status: 502, statusText: 'Bad Gateway' });
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('The backend is not reachable.');
  });
});
