import { Component, booleanAttribute, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SyncState } from './sync-state';
import { LocalDate, Translate, t } from '../shared/language';

/**
 * Sync progress, pauses, errors and the actions that go with them. In full on the Settings page, with the last sync
 * and Sync now; compact in the app shell, where it only shows up while a sync runs or something went wrong.
 */
@Component({
  selector: 'app-sync-indicator',
  imports: [LocalDate, RouterLink, Translate],
  templateUrl: './sync-indicator.html',
  styleUrl: './sync-indicator.scss',
})
export class SyncIndicator {
  protected readonly sync = inject(SyncState);

  /** Only what needs the Athlete's attention: progress, errors and reconnecting. */
  readonly compact = input(false, { transform: booleanAttribute });

  /** The backend's error in the Language; why a sync failed stays as the backend found it. */
  protected errorText(error: string): string {
    const failed = 'Sync failed: ';
    return error.startsWith(failed) ? t('Sync failed: {reason}', { reason: error.slice(failed.length) }) : t(error);
  }
}
