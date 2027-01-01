import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { Translate, t } from '../shared/language';
import { GoalRacePlan } from './goal-race-plan';
import { PhaseShape, TrainingPlanRequest, restructured } from './training-plan';

/**
 * The dialog on a Goal Race's Training Plan: the form for its Phases, and the way to take a plan from a file, which is
 * how a race gets one, and to delete it. What it changes, it saves through the page's GoalRacePlan.
 */
@Component({
  selector: 'app-training-plan-editor',
  imports: [Translate],
  templateUrl: './training-plan-editor.html',
  styleUrl: './training-plan-editor.scss',
})
export class TrainingPlanEditor {
  private readonly injector = inject(Injector);

  /** The race and its plan, and the way to save it. */
  readonly plans = input.required<GoalRacePlan>();

  /** Null while the race has no plan. */
  protected readonly plan = computed(() => this.plans().plan());
  protected readonly saving = computed(() => this.plans().saving());

  /** The Phases as typed; null while their dialog is closed. */
  protected readonly structure = signal<{ phases: PhaseShape[] } | null>(null);
  /** What kept the dialog from saving. */
  protected readonly errors = signal<string[]>([]);

  private readonly structureDialog = viewChild.required<ElementRef<HTMLDialogElement>>('structureDialog');

  /** Opens the dialog on the plan's Phases; without a plan there are none, and the dialog takes one from a file. */
  editStructure(): void {
    const plan = this.plan();
    this.structure.set({
      phases: plan?.phases.map((phase, from) => ({ name: phase.name, note: phase.note ?? '', weeks: phase.weeks.length, from })) ?? [],
    });
    this.errors.set([]);
    afterNextRender(() => this.structureDialog().nativeElement.showModal(), { injector: this.injector });
  }

  protected setPhase(index: number, change: Partial<PhaseShape>): void {
    this.structure.update((s) => s && { ...s, phases: s.phases.map((phase, i) => (i === index ? { ...phase, ...change } : phase)) });
  }

  protected addPhase(): void {
    this.structure.update((s) => s && { ...s, phases: [...s.phases, { name: t('Phase {number}', { number: s.phases.length + 1 }), note: '', weeks: 4, from: null }] });
  }

  protected removePhase(index: number): void {
    this.structure.update((s) => s && { ...s, phases: s.phases.filter((_, i) => i !== index) });
  }

  protected close(): void {
    this.structure.set(null);
    this.errors.set([]);
    this.structureDialog().nativeElement.close();
  }

  /** Closed with Esc: the edit is dropped, as with Cancel. */
  protected dialogClosed(): void {
    if (this.structure() !== null) this.close();
  }

  /** Saves the plan with its Phases as typed; asks first when weeks planned so far would go. */
  protected async saveStructure(event: Event): Promise<void> {
    event.preventDefault();
    const { phases } = this.structure()!;
    // A number input is NaN while it is empty.
    if (phases.some((phase) => !Number.isInteger(phase.weeks) || phase.weeks < 1)) {
      this.errors.set([t('A Phase has a whole number of weeks, at least one.')]);
      return;
    }

    const { plan, lostWeeks } = restructured(this.plan()!, phases);
    if (lostWeeks > 0 && !confirm(t('{count} of the weeks planned so far are taken away, with what is planned for them. Save anyway?', { count: lostWeeks })))
      return;
    await this.save(plan);
  }

  /** Saves the plan in a file the Athlete picked, in place of the one the race has. */
  protected async importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    // So picking the same file again, say after mending it, imports it again.
    input.value = '';
    if (!file) return;
    const race = this.plans().race()!;
    if (this.plan() && !confirm(t('Replace the Training Plan of {race} with the one in {file}?', { race: race.name, file: file.name }))) return;
    let plan: TrainingPlanRequest;
    try {
      plan = JSON.parse(await file.text());
    } catch {
      this.errors.set([t('{file} is not a Training Plan file.', { file: file.name })]);
      return;
    }
    await this.save(plan);
  }

  protected async remove(): Promise<void> {
    if (!confirm(t('Delete the Training Plan of {race}, with everything planned for its weeks?', { race: this.plans().race()!.name }))) return;
    if (await this.plans().remove()) this.close();
    else this.errors.set([t('The Training Plan could not be deleted.')]);
  }

  /** The dialog closes once the plan is saved, and otherwise tells what kept it from saving. */
  private async save(plan: TrainingPlanRequest): Promise<void> {
    const errors = await this.plans().save(plan);
    if (errors.length) this.errors.set(errors);
    else this.close();
  }
}
