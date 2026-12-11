import { httpResource } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AthleteSettings } from '../shared/athlete-settings';
import { addDays, monthName, today } from '../shared/dates';
import { formatOneDecimal } from '../shared/format';
import { openUnlessLink } from '../shared/open-unless-link';
import { shoeWear } from '../shared/shoe-wear';
import { Units } from '../shared/units';
import { reloadOnSync } from '../sync/reload-on-sync';
import { Shoe, recentWeeks } from './shoe';
import { LocalDate, Translate, t } from '../shared/language';

/** The Shoes' colours, in list order; they repeat past the last. */
const shoeColors = ['var(--accent)', 'var(--teal)', 'var(--amber)', 'var(--met)', '#a78bfa'];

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

  /** Each Shoe with its share of all Shoes' distance; the first active one is the most recently used. */
  protected readonly cards = computed(() => {
    const shoes = this.shoes.hasValue() ? this.shoes.value() : [];
    const total = shoes.reduce((sum, s) => sum + s.distance, 0);
    const latest = shoes.find((s) => !s.retired && s.lastRun);
    return shoes.map((shoe, i) => ({
      shoe,
      distance: formatOneDecimal(this.units.fromMetres(shoe.distance)),
      share: total ? Math.round((shoe.distance / total) * 100) : 0,
      average: shoe.runs ? formatOneDecimal(this.units.fromMetres(shoe.distance / shoe.runs)) : '–',
      latest: shoe === latest,
      color: shoeColors[i % shoeColors.length],
      wear: shoe.retired ? null : this.wear(shoe),
    }));
  });

  /** Side by side once there are two Shoes to compare. */
  protected readonly comparison = computed(() => {
    const cards = this.cards();
    if (cards.length < 2) return [];
    const metric = (label: string, of: (s: Shoe) => number, format: (v: number) => string) => {
      const max = Math.max(1e-9, ...cards.map((c) => of(c.shoe)));
      return {
        label,
        rows: cards.map((c) => ({ name: c.shoe.name, color: c.color, value: format(of(c.shoe)), width: (of(c.shoe) / max) * 100 })),
      };
    };
    return [
      metric(t('Distance'), (s) => s.distance, (v) => `${formatOneDecimal(this.units.fromMetres(v))} ${this.units.unit()}`),
      metric(t('Runs'), (s) => s.runs, (v) => String(v)),
      metric(t('Avg per Run'), (s) => (s.runs ? s.distance / s.runs : 0), (v) => this.units.distance(v, 1)),
    ];
  });

  constructor() {
    reloadOnSync(() => this.shoes.reload());
  }

  /** The whole card opens the Shoe's Runs; its name stays a link of its own. */
  protected open(shoeId: string, event: MouseEvent): void {
    openUnlessLink(event, this.router, ['/runs'], { queryParams: { shoe: shoeId } });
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
