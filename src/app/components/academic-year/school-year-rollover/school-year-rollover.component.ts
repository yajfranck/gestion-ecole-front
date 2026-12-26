import { CampusAccessService } from '../../../core/campus-access.service';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import type { FeeOverride, RolloverPreview, RolloverResult } from '../../../models/rollover/rollover.model';
import type { TuitionFee } from '../../../models/tuition/tuition.model';
import { SchoolYearRolloverService } from '../../../service/school-year-rollover-service/school-year-rollover.service';
import { apiError } from '../../../shared/api-error';
import { subscriptionError } from '../../../shared/subscription-error';

const MAX_CLASSROOMS = 200;

/** Même règle que le serveur : décalage du nombre d'années entre les deux débuts, 29 février ramené au 28. */
export function shiftDueDate(dueDate: string, years: number): string {
  const [year, month, day] = dueDate.split('-').map(Number);
  const last = new Date(Date.UTC(year + years, month, 0)).getUTCDate();
  return [String(year + years).padStart(4, '0'), String(month).padStart(2, '0'), String(Math.min(day, last)).padStart(2, '0')].join('-');
}

/** Aperçu puis copie des salles, matières et frais de l'année précédente vers l'année affichée. */
@Component({
  selector: 'app-school-year-rollover',
  imports: [FormsModule, RouterLink, MoneyPipe],
  templateUrl: './school-year-rollover.component.html',
  styleUrl: './school-year-rollover.component.css'
})
export class SchoolYearRolloverComponent {
  protected readonly campusAccess = inject(CampusAccessService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly api = inject(SchoolYearRolloverService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly busyChange = output<boolean>();
  readonly closed = output<void>();
  protected readonly preview = signal<RolloverPreview | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly result = signal<RolloverResult | null>(null);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly includeAnnualFees = signal(true);
  protected readonly overrides = signal<Readonly<Record<string, FeeOverride>>>({});
  private request?: Subscription;

  protected readonly allSelected = computed(() => {
    const rooms = this.preview()?.classrooms ?? [];
    return rooms.length > 0 && this.selected().size === Math.min(rooms.length, MAX_CLASSROOMS);
  });
  /** Frais effectivement copiés avec la sélection : ceux des classes choisies et, au choix, les frais de toute l'année. */
  protected readonly includedFees = computed(() => {
    const preview = this.preview();
    if (!preview) return [];
    const classIds = new Set(preview.classrooms.filter(room => this.selected().has(room.classroom.id)).map(room => room.schoolClass.id));
    return preview.fees.filter(fee => fee.schoolClassIds.length ? fee.schoolClassIds.some(id => classIds.has(id)) : this.includeAnnualFees());
  });
  protected readonly hasAnnualFees = computed(() => this.preview()?.fees.some(fee => !fee.schoolClassIds.length) ?? false);
  protected readonly invalidFees = computed(() => this.includedFees().filter(fee => this.dateInvalid(fee) || !this.typeId(fee)));
  protected readonly canSubmit = computed(() => this.selected().size > 0 && this.selected().size <= MAX_CLASSROOMS && !this.invalidFees().length && !this.saving());

  constructor() {
    effect(() => { this.establishmentId(); this.academicYearId(); untracked(() => this.load()); });
  }

  protected load(): void {
    this.request?.unsubscribe();
    this.preview.set(null);
    this.result.set(null);
    this.error.set(null);
    this.loadError.set(null);
    if (!this.access.hasPermission('can_school_year_rollover', this.establishmentId())) { this.loading.set(false); return; }
    this.loading.set(true);
    this.request = this.api.preview(this.establishmentId(), this.academicYearId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: preview => {
        this.selected.set(new Set(preview.classrooms.slice(0, MAX_CLASSROOMS).map(room => room.classroom.id)));
        this.includeAnnualFees.set(true);
        this.overrides.set({});
        this.preview.set(preview);
        this.loading.set(false);
      },
      error: (error: unknown) => { this.loadError.set(this.message(error)); this.loading.set(false); }
    });
  }

  protected toggle(id: string, checked: boolean): void {
    this.selected.update(current => {
      const next = new Set(current);
      if (checked && next.size < MAX_CLASSROOMS) next.add(id); else if (!checked) next.delete(id);
      return next;
    });
  }

  protected toggleAll(checked: boolean): void {
    this.selected.set(new Set(checked ? this.preview()?.classrooms.slice(0, MAX_CLASSROOMS).map(room => room.classroom.id) : []));
  }

  protected dueDate(fee: TuitionFee): string {
    const override = this.overrides()[fee.id]?.dueDate;
    if (override !== undefined) return override;
    const preview = this.preview();
    if (!preview?.sourceYear) return fee.dueDate;
    return shiftDueDate(fee.dueDate, Number(preview.targetYear.startsOn.slice(0, 4)) - Number(preview.sourceYear.startsOn.slice(0, 4)));
  }

  protected dateInvalid(fee: TuitionFee): boolean {
    const year = this.preview()?.targetYear;
    const date = this.dueDate(fee);
    return !year || !date || date < year.startsOn || date > year.endsOn;
  }

  /** Type actif repris par défaut ; vide lorsque l'ancien type est archivé et doit être remplacé. */
  protected typeId(fee: TuitionFee): string {
    const types = this.preview()?.feeTypes.filter(type => type.enabled) ?? [];
    const id = this.overrides()[fee.id]?.feeTypeId ?? fee.feeTypeId;
    return types.find(type => type.id === id || (!id && type.code === fee.feeTypeCode))?.id ?? '';
  }

  protected override(fee: TuitionFee, change: FeeOverride): void {
    this.overrides.update(current => ({ ...current, [fee.id]: { ...current[fee.id], ...change } }));
  }

  protected copy(): void {
    const source = this.preview()?.sourceYear;
    if (!source || !this.canSubmit() || !this.access.hasPermission('can_school_year_rollover', this.establishmentId())) return;
    this.saving.set(true);
    this.busyChange.emit(true);
    this.error.set(null);
    // Le serveur refuse un ajustement portant sur un frais non repris.
    const included = this.includedFees().filter(fee => this.overrides()[fee.id]);
    this.api.copy(this.establishmentId(), this.academicYearId(), {
      sourceAcademicYearId: source.id,
      classroomIds: [...this.selected()],
      includeAnnualFees: this.includeAnnualFees(),
      feeOverrides: Object.fromEntries(included.map(fee => [fee.id, this.overrides()[fee.id]]))
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.saving.set(false); this.busyChange.emit(false); this.result.set(result); },
      error: (error: unknown) => { this.saving.set(false); this.busyChange.emit(false); this.error.set(this.message(error)); }
    });
  }

  protected created(links: readonly { created: boolean }[]): number { return links.filter(link => link.created).length; }

  private message(error: unknown): string {
    const subscription = subscriptionError(error);
    if (subscription) return subscription;
    if (error instanceof HttpErrorResponse) {
      if (error.status === 403) return 'Reprise refusée. Elle est réservée au personnel de l’établissement habilité, avec une licence couvrant les classes et, pour copier des frais, les finances.';
      if (error.status === 404) return 'L’année précédente ou une salle choisie n’est plus disponible. Rechargez l’aperçu.';
      if (error.status === 409) return 'Une salle ou un frais de l’année cible utilise déjà le même code ou le même nom avec d’autres valeurs, ou est archivé. Aucune donnée n’a été copiée.';
      if (error.status === 400) return 'La reprise contient une date d’échéance ou un type de frais refusé. Aucune donnée n’a été copiée.';
    }
    return apiError(error);
  }
}
