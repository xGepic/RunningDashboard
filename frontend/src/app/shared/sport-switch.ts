import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Translate } from './language';

/** The history page shown: Runs, Rides or Swims. */
export type HistoryPage = 'runs' | 'rides' | 'swims';

/**
 * Switches between Run, Ride and Swim history. Nothing carries from one list to the other (the Runs' month and
 * search, sort order and page); the Distance Unit comes from Settings.
 */
@Component({
  selector: 'app-sport-switch',
  imports: [RouterLink, Translate],
  template: `
    <nav class="segmented" [attr.aria-label]="'History' | t">
      <a routerLink="/runs" [attr.aria-current]="current() === 'runs' ? 'page' : null">{{ 'Runs' | t }}</a>
      <a routerLink="/rides" [attr.aria-current]="current() === 'rides' ? 'page' : null">{{ 'Rides' | t }}</a>
      <a routerLink="/swims" [attr.aria-current]="current() === 'swims' ? 'page' : null">{{ 'Swims' | t }}</a>
    </nav>
  `,
})
export class SportSwitch {
  readonly current = input.required<HistoryPage>();
}
