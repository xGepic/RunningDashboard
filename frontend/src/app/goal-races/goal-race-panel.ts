import { NgTemplateOutlet } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { DistanceUnit, formatDifference, formatDuration, parseDuration, unitName } from '../shared/format';
import { Units } from '../shared/units';
import { daysBetween, localDate, today } from '../shared/dates';
import { FieldErrors, fieldErrorsOf, formError } from '../shared/field-errors';
import { GoalRace, GoalRaceRequest, distancePresets, targetPaceOf } from './goal-race';
import { LocalDate, Translate, t } from '../shared/language';
import { blockStart, blockTimeline } from './training-block';

/** The distance picker's choice for a distance that is not a preset. */
const custom = 'custom';

/** For "Enter the distance in miles, e.g. 10." */
const customDistanceExamples: Record<DistanceUnit, string> = { km: '15.5', mi: '10' };

/** The next Goal Race with its countdown and Training Block, the list of every Goal Race, the form to add one, and a modal to edit one. */
@Component({
  selector: 'app-goal-race-panel',
  imports: [LocalDate, NgTemplateOutlet, ReactiveFormsModule, Translate],
  templateUrl: './goal-race-panel.html',
  styleUrl: './goal-race-panel.scss',
})
export class GoalRacePanel {
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);

  /** Every Goal Race, as GET /api/goal-races lists them. */
  readonly races = input.required<GoalRace[]>();

  /** Whether to show the next Goal Race; off where the page already shows that race. */
  readonly showNext = input(true);

  /** The id of the Goal Race whose Training Plan the page shows, so the list does not offer to show that one. */
  readonly shownPlanOf = input<number | null>(null);

  /** The Athlete asked for the Training Plan of this Goal Race. */
  readonly planPicked = output<GoalRace>();

  /** A Goal Race was added, changed or deleted, so whatever shows Goal Races needs to load them again. */
  readonly changed = output<void>();

  protected readonly presets = distancePresets;
  protected readonly custom = custom;
  protected readonly formError = formError;
  protected readonly formatDuration = formatDuration;
  protected readonly formatDifference = formatDifference;
  /** Distance and Target Pace are shown, and a custom distance typed, in the Distance Unit. */
  protected readonly units = inject(Units);

  /** The race being edited; null while the form creates a new one. */
  protected readonly editing = signal<GoalRace | null>(null);
  protected readonly errors = signal<FieldErrors>({});
  protected readonly saving = signal(false);

  private readonly formBuilder = inject(NonNullableFormBuilder);

  protected readonly form = this.formBuilder.group({
    name: '',
    date: '',
    /** A preset's distance in metres, as text, or "custom". */
    distance: String(distancePresets[0].distance),
    /** In the Distance Unit. */
    customDistance: '',
    /** h:mm:ss, or empty for none. */
    targetTime: '',
    /** From a number input: null while it is empty or not a number. */
    trainingBlockWeeks: this.formBuilder.control<number | null>(16),
  });

  private readonly editDialog = viewChild.required<ElementRef<HTMLDialogElement>>('editDialog');
  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  /** The nearest Goal Race from today on, with its countdown and the weeks of its Training Block. */
  protected readonly next = computed(() => {
    const now = today();
    const race = this.races()
      .filter((r) => localDate(r.date) >= now)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    if (!race) return null;
    const start = localDate(race.trainingBlockStart);
    return {
      race,
      daysToRace: daysBetween(now, localDate(race.date)),
      daysToStart: daysBetween(now, start),
      ...blockTimeline(start, localDate(race.date), now),
      targetPace: targetPaceOf(race),
    };
  });

  /** While a Goal Race is upcoming no other can be added, so the form to add one shows only without one. */
  protected readonly newFormShown = computed(() => this.editing() === null && this.next() === null);

  /** Where the Training Block of the race being entered would start, as the form stands; a Training Plan sets its length. */
  protected readonly blockPreview = computed(() => {
    const { date, trainingBlockWeeks } = this.formValue();
    const weeks = this.editing()?.trainingPlanLength ?? trainingBlockWeeks;
    if (!date || !weeks || weeks < 1 || !Number.isInteger(weeks)) return null;
    const race = localDate(date);
    return { start: blockStart(race, weeks), race };
  });

  protected distanceLabel(metres: number): string {
    return presetFor(metres)?.name ?? this.units.distance(metres);
  }

  /** Opens the modal with the form on <code>race</code>. */
  edit(race: GoalRace): void {
    const preset = presetFor(race.distance);
    this.form.setValue({
      name: race.name,
      date: race.date,
      distance: preset ? String(preset.distance) : custom,
      customDistance: preset ? '' : this.units.inputValue(race.distance),
      targetTime: race.targetTime === null ? '' : formatDuration(race.targetTime),
      trainingBlockWeeks: race.trainingPlanLength ?? race.trainingBlockWeeks,
    });
    // A Training Plan sets the block's length, so it is not typed here while the race has one.
    this.form.controls.trainingBlockWeeks[race.trainingPlanLength ? 'disable' : 'enable']();
    this.errors.set({});
    this.editing.set(race);
    // Opened once the form is in it, so its first field gets the focus.
    afterNextRender(() => this.editDialog().nativeElement.showModal(), { injector: this.injector });
  }

  protected cancel(): void {
    this.form.reset();
    this.form.controls.trainingBlockWeeks.enable();
    this.errors.set({});
    this.editing.set(null);
    this.editDialog().nativeElement.close();
  }

  /** Closed with Esc: the edit is dropped, as with Cancel. */
  protected dialogClosed(): void {
    if (this.editing() !== null) this.cancel();
  }

  protected save(): void {
    const value = this.form.getRawValue();
    const targetTime = value.targetTime.trim() === '' ? null : parseDuration(value.targetTime);
    // A custom distance saved as it was keeps its metres, though the field shows it rounded.
    const distance = value.distance === custom ? this.units.parse(value.customDistance, this.editing()?.distance ?? null) : Number(value.distance);
    const weeks = value.trainingBlockWeeks;

    // What the API could not even read gets its message here, in the units the Athlete typed.
    const typingErrors: FieldErrors = {};
    if (targetTime === null && value.targetTime.trim() !== '')
      typingErrors['targetTime'] = [t('Write the Target Time as h:mm:ss, e.g. 4:59:59.')];
    if (value.distance === custom && distance === null)
      typingErrors['customDistance'] = [
        t('Enter the distance in {unit}, e.g. {example}.', { unit: unitName(this.units.unit()), example: customDistanceExamples[this.units.unit()] }),
      ];
    if (weeks !== null && !Number.isInteger(weeks))
      typingErrors['trainingBlockWeeks'] = [t('The Training Block is a whole number of weeks.')];
    if (Object.keys(typingErrors).length > 0) {
      this.errors.set(typingErrors);
      return;
    }

    const request: GoalRaceRequest = { name: value.name, date: value.date || null, distance, targetTime, trainingBlockWeeks: weeks };
    const editing = this.editing();
    const submission = editing
      ? this.http.put<GoalRace>(`/api/goal-races/${editing.id}`, request)
      : this.http.post<GoalRace>('/api/goal-races', request);

    this.saving.set(true);
    submission.subscribe({
      next: () => {
        this.saving.set(false);
        this.cancel();
        this.changed.emit();
      },
      error: (response: HttpErrorResponse) => {
        this.saving.set(false);
        this.errors.set(fieldErrorsOf(response, t('The Goal Race could not be saved.')));
      },
    });
  }

  protected remove(race: GoalRace): void {
    if (!confirm(t('Delete {race}?', { race: race.name }))) return;
    this.http.delete(`/api/goal-races/${race.id}`).subscribe({
      next: () => {
        if (this.editing()?.id === race.id) this.cancel();
        this.changed.emit();
      },
      error: () => this.errors.set({ [formError]: [`${race.name} could not be deleted.`] }),
    });
  }
}

function presetFor(metres: number) {
  return distancePresets.find((preset) => preset.distance === metres);
}
