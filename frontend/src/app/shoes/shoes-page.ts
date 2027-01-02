import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AthleteSettings } from '../shared/athlete-settings';
import { ChartTheme } from '../shared/chart-theme';
import { Observable } from 'rxjs';
import { addDays, monthName, today } from '../shared/dates';
import { fieldErrorsOf } from '../shared/field-errors';
import { formatOneDecimal } from '../shared/format';
import { openUnlessLink } from '../shared/open-unless-link';
import { shoeWear } from '../shared/shoe-wear';
import { Units } from '../shared/units';
import { reloadOnSync } from '../sync/reload-on-sync';
import { Shoe, recentWeeks } from './shoe';
import { LocalDate, Translate, t } from '../shared/language';

/**
 * The Shoes, which are kept here and not on Garmin: added, renamed and retired on this page. One of them is the
 * current Shoe, which every new Run gets.
 */
@Component({
  selector: 'app-shoes-page',
  imports: [LocalDate, RouterLink, Translate],
  templateUrl: './shoes-page.html',
  styleUrl: './shoes-page.scss',
})
export class ShoesPage {
  protected readonly shoes = httpResource<Shoe[]>(() => '/api/shoes');
  /** Distances in the Distance Unit, the Maximum Distance too. */
  protected readonly units = inject(Units);
  private readonly settings = inject(AthleteSettings);
  private readonly router = inject(Router);
  private readonly theme = inject(ChartTheme);
  private readonly http = inject(HttpClient);

  /** The name of a Shoe to add, as typed. */
  protected readonly newName = signal('');
  /** The id of the Shoe whose name is being edited. */
  protected readonly renaming = signal<string | null>(null);
  protected readonly saving = signal(false);
  /** Why the last change could not be saved; until the next one. */
  protected readonly saveError = signal<string | null>(null);

  /** Each Shoe with its share of all Shoes' distance. */
  protected readonly cards = computed(() => {
    const shoes = this.shoes.hasValue() ? this.shoes.value() : [];
    const shoeColors = this.theme.colors().shoes;
    const total = shoes.reduce((sum, s) => sum + s.distance, 0);
    return shoes.map((shoe, i) => ({
      shoe,
      distance: formatOneDecimal(this.units.fromMetres(shoe.distance)),
      share: total ? Math.round((shoe.distance / total) * 100) : 0,
      average: shoe.runs ? formatOneDecimal(this.units.fromMetres(shoe.distance / shoe.runs)) : '–',
      color: shoeColors[i % shoeColors.length],
      wear: shoe.retired ? null : this.wear(shoe),
    }));
  });

  constructor() {
    reloadOnSync(() => this.shoes.reload());
  }

  /** The whole card opens the Shoe's Runs; its name stays a link of its own. */
  protected open(shoeId: string, event: MouseEvent): void {
    openUnlessLink(event, this.router, ['/runs'], { queryParams: { shoe: shoeId } });
  }

  protected add(): void {
    this.save(this.http.post('/api/shoes', { name: this.newName().trim() }), () => this.newName.set(''));
  }

  protected rename(shoe: Shoe, name: string): void {
    this.save(this.http.patch(`/api/shoes/${shoe.id}`, { name: name.trim() }), () => this.renaming.set(null));
  }

  /** A retired Shoe keeps its Runs, but is no longer offered for a Run; retiring the current Shoe leaves none current. */
  protected retire(shoe: Shoe, retired: boolean): void {
    this.save(this.http.patch(`/api/shoes/${shoe.id}`, { retired }));
  }

  /** From now on every new Run gets this Shoe. */
  protected makeCurrent(shoe: Shoe): void {
    this.save(this.http.patch('/api/settings', { currentShoeId: shoe.id }));
  }

  private save(request: Observable<unknown>, saved?: () => void): void {
    this.saving.set(true);
    this.saveError.set(null);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        saved?.();
        this.shoes.reload();
      },
      error: (response: HttpErrorResponse) => {
        this.saving.set(false);
        this.saveError.set(Object.values(fieldErrorsOf(response, t('The Shoe could not be saved.')))[0][0]);
      },
    });
  }

  /** How far a Shoe is towards the Maximum Distance, the same for every Shoe and set in Settings. */
  private wear(shoe: Shoe) {
    const maxDistance = this.settings.shoeMaximumDistance();
    const left = maxDistance - shoe.distance;
    return {
      max: this.units.totalDistance(maxDistance),
      percent: Math.min(100, (shoe.distance / maxDistance) * 100),
      status: shoeWear(shoe.distance, maxDistance),
      note: left < 0 ? t('{distance} over', { distance: this.units.totalDistance(-left) }) : t('{distance} left', { distance: this.units.totalDistance(left) }),
      due: left > 0 ? this.due(shoe, left) : null,
    };
  }

  /** When the Shoe reaches the Maximum Distance if it keeps the distance of its recent weeks: "Due around Mar 2027 · 24.5 km/week lately". */
  private due(shoe: Shoe, left: number): string {
    if (shoe.recentDistance <= 0) return t('No Runs in the last {count} weeks', { count: recentWeeks });
    const perDay = shoe.recentDistance / (recentWeeks * 7);
    const date = addDays(today(), Math.ceil(left / perDay));
    return t('Due around {month} · {distance}/week lately', { month: `${monthName(date.getMonth())} ${date.getFullYear()}`, distance: this.units.distance(shoe.recentDistance / recentWeeks, 1) });
  }
}
