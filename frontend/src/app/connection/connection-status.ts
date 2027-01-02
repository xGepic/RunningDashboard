import { httpResource } from '@angular/common/http';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { reloadOnSync } from '../sync/reload-on-sync';
import { SyncIndicator } from '../sync/sync-indicator';
import { Connection } from './connection';
import { Translate } from '../shared/language';

@Component({
  selector: 'app-connection-status',
  imports: [RouterLink, SyncIndicator, Translate],
  templateUrl: './connection-status.html',
  styleUrl: './connection-status.scss',
})
export class ConnectionStatus {
  protected readonly connection = httpResource<Connection>(() => '/api/connection');

  constructor() {
    // Connected on the Settings page meanwhile, or the first Runs came in, and with them the Athlete's name.
    reloadOnSync(() => this.connection.reload());
  }

  /** "AR" for Alex Runner: the first letters of the first and the last name. */
  protected initials(name: string): string {
    const names = name.trim().split(/\s+/);
    return `${names[0].charAt(0)}${names.length > 1 ? names[names.length - 1].charAt(0) : ''}`.toUpperCase();
  }
}
