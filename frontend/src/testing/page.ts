import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Provider, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Routes, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideEchartsCore } from 'ngx-echarts';

/** In place of a body: the request fails with this status. */
export class Failure {
  constructor(readonly status: number) {}
}

/** Answers a request with an error, a server error unless told otherwise. */
export const failing = (status = 500) => new Failure(status);

/**
 * What the API answers, by a request's URL without its parameters: a body, `failing()`, or a function of the request
 * for an answer that depends on its parameters. Only GETs are answered; a URL that is not here stays open for the test.
 */
export type Answers = Record<string, unknown>;

/** What every page asks for, answered as an idle dashboard in kilometres, without Breaks. */
const defaults: Answers = {
  '/api/sync': { running: false, importedActivities: 0, lastSyncedAt: null },
  '/api/settings': { distanceUnit: 'km' },
  '/api/breaks': [],
};

/** A page as a spec sees it. */
export interface Page {
  element: HTMLElement;
  http: HttpTestingController;
  /** Every request answered so far, in the order they were answered; a request a reload repeated is here twice. */
  requests: HttpRequest<unknown>[];
  /** The last request answered for `url`, say to look at its parameters. */
  requestTo(url: string): HttpRequest<unknown>;
  /** Renders what changed and answers what the page then asks for, with `more` in place of the answers so far. */
  settle(more?: Answers): Promise<void>;
  /** The texts of every element `selector` finds, each with its white space as one space. */
  texts(selector: string): string[];
}

/**
 * The providers a page needs in a spec: the API as a test double, the router with `routes`, and charts that draw
 * nothing; and what jsdom lacks for them. Call before each test; a component can be overridden after it.
 */
export function configurePage(options: { routes?: Routes; providers?: Provider[] } = {}): void {
  // jsdom has no ResizeObserver, which a chart needs, and no modal dialogs.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter(options.routes ?? [], withComponentInputBinding()),
      // jsdom cannot draw: a spec reads a chart's options or raises its events instead.
      provideEchartsCore({ echarts: { init: () => new Proxy({}, { get: () => () => undefined }) } }),
      ...(options.providers ?? []),
    ],
  });
}

/** `page` on its own, with the API answering `answers`, once it has asked for everything it shows. */
export async function renderPage<T>(page: Type<T>, answers: Answers = {}): Promise<Page & { fixture: ComponentFixture<T> }> {
  const fixture = TestBed.createComponent(page);
  return settled({ fixture }, () => fixture.detectChanges(), () => fixture.nativeElement as HTMLElement, answers);
}

/** The page the router shows at `url`, with the API answering `answers`, once it has asked for everything it shows. */
export async function openPage(url: string, answers: Answers = {}): Promise<Page & { harness: RouterTestingHarness }> {
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  return settled({ harness }, () => harness.detectChanges(), () => harness.routeNativeElement!, answers);
}

async function settled<T>(of: T, detectChanges: () => void, element: () => HTMLElement, answers: Answers): Promise<Page & T> {
  const http = TestBed.inject(HttpTestingController);
  const requests: HttpRequest<unknown>[] = [];
  let known = { ...defaults, ...answers };
  const settle = async (more: Answers = {}) => {
    known = { ...known, ...more };
    // A page asks for more once it has an answer, and again when the sync status comes in: until two rounds ask for nothing.
    for (let quiet = 0, round = 0; quiet < 2 && round < 30; round++) {
      detectChanges();
      const open = http.match((request) => request.method === 'GET' && request.url in known);
      for (const request of open) {
        if (request.cancelled) continue;
        requests.push(request.request);
        const answer = known[request.request.url];
        const body = typeof answer === 'function' ? answer(request.request) : answer;
        if (body instanceof Failure) request.flush(null, { status: body.status, statusText: 'Error' });
        else request.flush(body);
      }
      await new Promise((resolve) => setTimeout(resolve));
      quiet = open.length ? 0 : quiet + 1;
    }
    detectChanges();
  };
  await settle();
  return {
    ...of,
    // Read anew each time: the router shows another page's element after a navigation.
    get element() {
      return element();
    },
    http,
    requests,
    requestTo: (url) => requests.filter((request) => request.url === url).at(-1)!,
    settle,
    texts: (selector) => [...element().querySelectorAll(selector)].map((found) => found.textContent!.replace(/\s+/g, ' ').trim()),
  };
}
