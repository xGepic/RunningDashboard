import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { fieldErrorsOf } from '../shared/field-errors';
import { t } from '../shared/language';
import { reloadOnSync } from '../sync/reload-on-sync';
import { GoalRace } from './goal-race';
import { TrainingPlan, TrainingPlanRequest } from './training-plan';

/**
 * The Goal Races and the Training Plan of one of them: loaded, loaded again when Runs come in, and changed. A page
 * that shows a plan has one of these; create it in an injection context (a component's field initialiser).
 */
export class GoalRacePlan {
  private readonly http = inject(HttpClient);

  readonly goalRaces = httpResource<GoalRace[]>(() => '/api/goal-races');

  /** The Goal Race whose plan this is; none while the races are not there, or when `pick` finds none. */
  readonly race = computed(() => (this.goalRaces.hasValue() ? this.pick(this.goalRaces.value()) : null));

  /** Its id alone, so the plan is not asked for again when the Goal Races are loaded again and the race is still the same. */
  private readonly raceId = computed(() => this.race()?.id);

  /** An error (404) while the race has no plan. */
  private readonly resource = httpResource<TrainingPlan>(() => {
    const id = this.raceId();
    return id === undefined ? undefined : `/api/goal-races/${id}/training-plan`;
  });

  /** None while it is loading, while the race has none, and when it could not be loaded: see `loading` and `failed`. */
  readonly plan = computed(() => (this.resource.hasValue() ? this.resource.value() : null));

  /** Whether the plan could not be loaded; a race without a plan is not a failure. */
  readonly failed = computed(() => {
    const error = this.resource.error();
    return !!error && (error as Partial<HttpErrorResponse>).status !== 404;
  });

  /** Whether the plan is being asked for the first time, so it is not yet known whether the race has one. */
  readonly loading = computed(() => this.resource.isLoading() && !this.resource.hasValue());

  /** Whether a change to the plan is being saved. */
  readonly saving = signal(false);

  /** @param pick The race to show the plan of, from the Goal Races, newest first; it may read signals. */
  constructor(private readonly pick: (races: GoalRace[]) => GoalRace | null) {
    // What was run in the plan's weeks changes as Runs come in, and so does a Race Result.
    reloadOnSync(() => this.reload());
  }

  /** Loads the races and the plan again: a race was added, changed or deleted, so the plan's weeks may have moved. */
  reload(): void {
    this.goalRaces.reload();
    this.resource.reload();
  }

  /**
   * Saves `plan` as the race's Training Plan, whole, in place of the one it has.
   * @returns What kept it from saving, in the Language; nothing once it is saved.
   */
  async save(plan: TrainingPlanRequest): Promise<string[]> {
    this.saving.set(true);
    try {
      this.resource.set(await firstValueFrom(this.http.put<TrainingPlan>(`/api/goal-races/${this.raceId()}/training-plan`, plan)));
      // With the plan's length, the race's Training Block may have changed.
      this.goalRaces.reload();
      return [];
    } catch (response) {
      return Object.values(fieldErrorsOf(response as HttpErrorResponse, t('The Training Plan could not be saved.'))).flat();
    } finally {
      this.saving.set(false);
    }
  }

  /** Deletes the race's plan; the race keeps the Training Block the plan gave it. False if it could not be deleted. */
  async remove(): Promise<boolean> {
    try {
      await firstValueFrom(this.http.delete(`/api/goal-races/${this.raceId()}/training-plan`));
      this.reload();
      return true;
    } catch {
      return false;
    }
  }
}
