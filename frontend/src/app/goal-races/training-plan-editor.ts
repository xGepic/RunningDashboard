import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { addDays, localDate } from '../shared/dates';
import { fieldErrorsOf } from '../shared/field-errors';
import { unitName } from '../shared/format';
import { LocalDate, Translate, t } from '../shared/language';
import { Units } from '../shared/units';
import { GoalRace } from './goal-race';
import { DayKind, PlanDay, TrainingPlan, TrainingPlanRequest, dayKinds, emptyWeek, hasRun } from './training-plan';

/** Where a day is in a plan: the indexes of its Phase, its week in that Phase, and the day from Monday. */
export interface DayPlace {
  phase: number;
  week: number;
  day: number;
}

/** A Phase as the structure form has it. */
interface PhaseRow {
  name: string;
  note: string;
  /** From a number input: NaN while it is empty. */
  weeks: number;
  /** The plan's Phase its weeks come from, by index; null for a new Phase. */
  from: number | null;
}

/**
 * The dialogs that change a Goal Race's Training Plan: one for a Plan Day, one for its Phases, which also creates a
 * plan, takes one from a file and deletes it. Every change saves the plan whole, as does swapping two of its days.
 */
@Component({
  selector: 'app-training-plan-editor',
  imports: [LocalDate, ReactiveFormsModule, Translate],
  templateUrl: './training-plan-editor.html',
  styleUrl: './training-plan-editor.scss',
})
export class TrainingPlanEditor {
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  protected readonly units = inject(Units);

  readonly race = input.required<GoalRace>();
  /** Null while the race has no plan. */
  readonly plan = input.required<TrainingPlan | null>();

  /** The plan as saved. */
  readonly saved = output<TrainingPlan>();
  readonly removed = output<void>();

  protected readonly dayKinds = dayKinds;
  protected readonly hasRun = hasRun;

  /** The day being edited; null while its dialog is closed. */
  protected readonly place = signal<DayPlace | null>(null);
  /** The Phases as typed; null while their dialog is closed. */
  protected readonly structure = signal<{ phases: PhaseRow[] } | null>(null);
  /** What kept the open dialog from saving. */
  protected readonly errors = signal<string[]>([]);
  protected readonly saving = signal(false);

  private readonly formBuilder = inject(NonNullableFormBuilder);

  protected readonly dayForm = this.formBuilder.group({
    kind: this.formBuilder.control<DayKind>('rest'),
    title: '',
    note: '',
    /** In the Distance Unit; empty for none. */
    distance: '',
  });

  private readonly dayDialog = viewChild.required<ElementRef<HTMLDialogElement>>('dayDialog');
  private readonly structureDialog = viewChild.required<ElementRef<HTMLDialogElement>>('structureDialog');

  /** The week of the day being edited, and the day's date. */
  protected readonly editedDay = computed(() => {
    const place = this.place();
    const week = place && this.plan()?.phases[place.phase]?.weeks[place.week];
    return place && week ? { week, date: addDays(localDate(week.start), place.day), day: week.days[place.day] } : null;
  });

  /** Opens the dialog on the day at `place`. */
  editDay(place: DayPlace): void {
    const day = this.plan()!.phases[place.phase].weeks[place.week].days[place.day];
    this.dayForm.setValue({
      kind: day.kind,
      title: day.title ?? '',
      note: day.note ?? '',
      distance: day.distance === null ? '' : this.units.inputValue(day.distance),
    });
    this.errors.set([]);
    this.place.set(place);
    // Opened once the form is in it, so its first field gets the focus.
    afterNextRender(() => this.dayDialog().nativeElement.showModal(), { injector: this.injector });
  }

  /** Opens the dialog on the plan's Phases; without a plan, on one Phase as long as the race's own Training Block. */
  editStructure(): void {
    const plan = this.plan();
    this.structure.set({
      phases: plan
        ? plan.phases.map((phase, from) => ({ name: phase.name, note: phase.note ?? '', weeks: phase.weeks.length, from }))
        : [{ name: t('Phase {number}', { number: 1 }), note: '', weeks: this.race().trainingBlockWeeks, from: null }],
    });
    this.errors.set([]);
    afterNextRender(() => this.structureDialog().nativeElement.showModal(), { injector: this.injector });
  }

  /** Saves the plan with the days at `a` and `b` in each other's place, in whichever weeks they are. */
  swapDays(a: DayPlace, b: DayPlace): void {
    if (this.saving()) return;
    const phases = this.plan()!.phases.map((phase) => ({ ...phase, weeks: phase.weeks.map((week) => ({ days: [...week.days] })) }));
    const days = (place: DayPlace) => phases[place.phase].weeks[place.week].days;
    [days(a)[a.day], days(b)[b.day]] = [days(b)[b.day], days(a)[a.day]];
    this.put({ phases }, false);
  }

  protected setPhase(index: number, change: Partial<PhaseRow>): void {
    this.structure.update((s) => s && { ...s, phases: s.phases.map((phase, i) => (i === index ? { ...phase, ...change } : phase)) });
  }

  protected addPhase(): void {
    this.structure.update((s) => s && { ...s, phases: [...s.phases, { name: t('Phase {number}', { number: s.phases.length + 1 }), note: '', weeks: 4, from: null }] });
  }

  protected removePhase(index: number): void {
    this.structure.update((s) => s && { ...s, phases: s.phases.filter((_, i) => i !== index) });
  }

  protected close(): void {
    this.place.set(null);
    this.structure.set(null);
    this.errors.set([]);
    this.dayDialog().nativeElement.close();
    this.structureDialog().nativeElement.close();
  }

  /** Closed with Esc: the edit is dropped, as with Cancel. */
  protected dialogClosed(): void {
    if (this.place() !== null || this.structure() !== null) this.close();
  }

  protected saveDay(): void {
    const place = this.place()!;
    const plan = this.plan()!;
    const value = this.dayForm.getRawValue();
    const typed = hasRun(value.kind) ? value.distance.trim() : '';
    // A distance saved as it was keeps its metres, though the field shows it rounded.
    const distance = typed === '' ? null : this.units.parse(typed, plan.phases[place.phase].weeks[place.week].days[place.day].distance);
    if (typed !== '' && distance === null) {
      this.errors.set([t('Enter the distance in {unit}, e.g. {example}.', { unit: unitName(this.units.unit()), example: '8' })]);
      return;
    }

    const day: PlanDay = { kind: value.kind, title: value.title.trim() || null, note: value.note.trim() || null, distance };
    this.put({
      phases: plan.phases.map((phase, p) =>
        p !== place.phase
          ? phase
          : { ...phase, weeks: phase.weeks.map((week, w) => (w !== place.week ? week : { days: week.days.map((d, i) => (i === place.day ? day : d)) })) },
      ),
    });
  }

  /**
   * A Phase keeps its weeks from its first; weeks it no longer has room for go from its end, and new ones are weeks of
   * rest days.
   */
  protected saveStructure(event: Event): void {
    event.preventDefault();
    const { phases } = this.structure()!;
    if (phases.some((phase) => !Number.isInteger(phase.weeks) || phase.weeks < 1)) {
      this.errors.set([t('A Phase has a whole number of weeks, at least one.')]);
      return;
    }

    const planned = this.plan()?.phases ?? [];
    const kept = phases.reduce((sum, phase) => sum + (phase.from === null ? 0 : Math.min(phase.weeks, planned[phase.from].weeks.length)), 0);
    const before = planned.reduce((sum, phase) => sum + phase.weeks.length, 0);
    if (kept < before && !confirm(t('{count} of the weeks planned so far are taken away, with what is planned for them. Save anyway?', { count: before - kept })))
      return;

    this.put({
      phases: phases.map((phase) => {
        const weeks = phase.from === null ? [] : planned[phase.from].weeks;
        return { name: phase.name, note: phase.note, weeks: Array.from({ length: phase.weeks }, (_, i) => weeks[i] ?? emptyWeek()) };
      }),
    });
  }

  /** Saves the plan in a file the Athlete picked, in place of the one the race has. */
  protected async importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    // So picking the same file again, say after mending it, imports it again.
    input.value = '';
    if (!file) return;
    if (this.plan() && !confirm(t('Replace the Training Plan of {race} with the one in {file}?', { race: this.race().name, file: file.name }))) return;
    try {
      this.put(JSON.parse(await file.text()));
    } catch {
      this.errors.set([t('{file} is not a Training Plan file.', { file: file.name })]);
    }
  }

  protected remove(): void {
    const race = this.race();
    if (!confirm(t('Delete the Training Plan of {race}, with everything planned for its weeks?', { race: race.name }))) return;
    this.http.delete(`/api/goal-races/${race.id}/training-plan`).subscribe({
      next: () => {
        this.close();
        this.removed.emit();
      },
      error: () => this.errors.set([t('The Training Plan could not be deleted.')]),
    });
  }

  /** @param inDialog Whether a dialog is open to tell what kept the plan from saving; without one the browser tells it. */
  private put(plan: TrainingPlanRequest, inDialog = true): void {
    this.saving.set(true);
    this.http.put<TrainingPlan>(`/api/goal-races/${this.race().id}/training-plan`, plan).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.close();
        this.saved.emit(saved);
      },
      error: (response: HttpErrorResponse) => {
        this.saving.set(false);
        const errors = Object.values(fieldErrorsOf(response, t('The Training Plan could not be saved.'))).flat();
        if (inDialog) this.errors.set(errors);
        else alert(errors.join('\n'));
      },
    });
  }
}
