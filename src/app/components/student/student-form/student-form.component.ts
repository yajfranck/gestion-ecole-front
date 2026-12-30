import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import type { EnrollmentIdentity } from '../../../models/enrollment/enrollment-draft.model';
import { Student, StudentGender, StudentProfile } from '../../../models/student/student.model';
import { StudentService } from '../../../service/student-service/student.service';
import { isPastOrPresentDate, localDateKey } from '../../../shared/date-range';
import { apiError } from '../../../shared/api-error';

@Component({ selector: 'app-student-form', imports: [PermissionDirective, FormsModule], templateUrl: './student-form.component.html', styleUrl: './student-form.component.css' })
export class StudentFormComponent {
  protected readonly access = inject(WorkspaceAccessService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly api = inject(StudentService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly student = input<Student | null>(null);
  readonly initialIdentity = input<EnrollmentIdentity | null>(null);
  /** `student` vient de la fiche détaillée : ses informations de santé sont fiables, contrairement à une ligne de liste. */
  readonly detailed = input(false);
  /** Lieu de naissance et matricule national : laissés à la fiche de l'élève pendant une inscription. */
  readonly showCivilDetails = input(true);
  readonly embedded = input(false);
  /** Valide la création sans l'envoyer : la saisie est transmise par `prepared`. */
  readonly deferred = input(false);
  readonly prepared = output<StudentProfile>();
  readonly submitLabel = input('');
  readonly cancelLabel = input('Annuler');
  readonly busyChange = output<boolean>();
  readonly created = output<Student>();
  readonly updated = output<Student>();
  readonly canceled = output<void>();
  readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected firstName = '';
  protected lastName = '';
  protected dateOfBirth = '';
  protected healthNotes = '';
  protected gender: StudentGender | '' = '';
  protected placeOfBirth = '';
  protected nationalStudentNumber = '';
  protected readonly today = localDateKey;

  /** À la création, la santé peut être saisie ; en modification, elle exige le droit de la lire. */
  protected readonly healthAllowed = computed(() => !this.student() || this.access.hasPermission('can_student_health_read', this.establishmentId()));
  /** Valeur enregistrée ; `null` tant que la fiche détaillée n'a pas été lue. */
  protected readonly savedHealth = signal<string | null>(null);
  protected readonly healthError = signal<string | null>(null);
  private healthRequest?: Subscription;

  constructor() {
    effect(() => {
      const student = this.student();
      const initial = this.initialIdentity() ?? student;
      const detailed = this.detailed();
      const healthAllowed = this.healthAllowed();
      untracked(() => {
        if (initial) {
          this.firstName = initial.firstName; this.lastName = initial.lastName; this.dateOfBirth = this.initialIdentity()?.dateOfBirth ?? student?.dateOfBirth ?? '';
          this.gender = this.initialIdentity()?.gender ?? student?.gender ?? ''; this.placeOfBirth = student?.placeOfBirth ?? ''; this.nationalStudentNumber = student?.nationalStudentNumber ?? '';
        }
        this.healthRequest?.unsubscribe();
        this.savedHealth.set(null);
        this.healthError.set(null);
        this.healthNotes = student ? '' : initial?.healthNotes ?? '';
        if (!student || !healthAllowed) return;
        if (detailed) this.applyHealth(student); else this.loadHealth();
      });
    });
  }

  protected loadHealth(): void {
    const student = this.student();
    if (!student || !this.healthAllowed()) return;
    this.healthRequest?.unsubscribe();
    this.healthError.set(null);
    this.healthRequest = this.api.getStudent(this.establishmentId(), student.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: full => this.applyHealth(full),
      error: (error: unknown) => this.healthError.set(apiError(error))
    });
  }

  private applyHealth(student: Student): void {
    this.healthNotes = this.initialIdentity()?.healthNotes ?? student.healthNotes ?? '';
    this.savedHealth.set(student.healthNotes ?? '');
  }

  /** Notes modifiées, à transmettre ; `undefined` si rien n'a changé ou si le compte ne peut pas les lire. */
  private healthChange(): string | undefined {
    const notes = this.healthNotes.trim();
    if (!this.student()) return notes || undefined;
    if (!this.healthAllowed()) return undefined;
    const saved = this.savedHealth();
    // Fiche pas encore relue : une modification restaurée d'un brouillon reste en attente.
    if (saved === null) return this.initialIdentity()?.healthNotes ?? undefined;
    return notes === saved ? undefined : notes;
  }

  /** Champs d'état civil modifiés ; une chaîne vide efface la valeur enregistrée, sauf le sexe, seulement corrigible. */
  private civilChanges(): Partial<StudentProfile> {
    const student = this.student();
    const gender = this.gender && this.gender !== student?.gender ? { gender: this.gender } : {};
    if (!this.showCivilDetails()) return gender;
    const placeOfBirth = this.placeOfBirth.trim();
    const nationalStudentNumber = this.nationalStudentNumber.replace(/\s+/g, '').toUpperCase();
    return {
      ...gender,
      ...(placeOfBirth !== (student?.placeOfBirth ?? '') ? { placeOfBirth } : {}),
      ...(nationalStudentNumber !== (student?.nationalStudentNumber ?? '') ? { nationalStudentNumber } : {})
    };
  }

  /** Saisie en cours ; date de naissance, santé et sexe n'y figurent que s'ils diffèrent de la fiche enregistrée. */
  snapshot(): EnrollmentIdentity {
    const health = this.healthChange();
    const { gender } = this.civilChanges();
    return { firstName: this.firstName, lastName: this.lastName, ...(this.dateOfBirth !== (this.student()?.dateOfBirth ?? '') ? { dateOfBirth: this.dateOfBirth } : {}), ...(gender ? { gender } : {}), ...(health === undefined ? {} : { healthNotes: health }) };
  }
  submit(): void { this.save(); }

  canClose(): boolean {
    if (this.saving()) return false;
    const student = this.student();
    if (student ? this.firstName.trim() === student.firstName && this.lastName.trim() === student.lastName && this.healthChange() === undefined && this.dateOfBirth === (student.dateOfBirth ?? '') && !Object.keys(this.civilChanges()).length : !(this.firstName.trim() || this.lastName.trim() || this.dateOfBirth || this.healthNotes || Object.keys(this.civilChanges()).length)) return true;
    this.confirmation.confirm('Abandonner la saisie de cet élève ?', () => this.canceled.emit());
    return false;
  }

  protected save(): void {
    const existing = this.student();
    if (!this.access.hasPermission(existing ? 'can_student_update' : 'can_student_create', this.establishmentId())) return;
    if (existing && (existing.establishmentId !== this.establishmentId() || !existing.enabled)) return;
    if (this.saving()) return;
    const firstName = this.firstName.trim();
    const lastName = this.lastName.trim();
    if (!firstName || !lastName || firstName.length > 100 || lastName.length > 100) {
      this.error.set('Le prénom et le nom sont obligatoires, avec 100 caractères maximum chacun.'); return;
    }
    if (!isPastOrPresentDate(this.dateOfBirth)) { this.error.set('La date de naissance doit être une date valide, aujourd’hui ou dans le passé.'); return; }
    // Le contrat autorise la correction de la date de naissance, jamais son effacement.
    if (existing && existing.dateOfBirth && !this.dateOfBirth) { this.error.set('La date de naissance peut être corrigée, mais pas effacée.'); return; }
    if (this.healthNotes.length > 4000) { this.error.set('Le champ Santé est limité à 4 000 caractères.'); return; }
    const civil = this.civilChanges();
    if (civil.nationalStudentNumber && !/^[A-Z0-9][A-Z0-9/-]{0,29}$/.test(civil.nationalStudentNumber)) { this.error.set('Le matricule national accepte 30 lettres, chiffres, tirets ou barres obliques.'); return; }
    const changes: Partial<StudentProfile> = { ...civil };
    if (existing) {
      if (firstName !== existing.firstName) changes.firstName = firstName;
      if (lastName !== existing.lastName) changes.lastName = lastName;
      const health = this.healthChange();
      if (health !== undefined) {
        if (this.savedHealth() === null) { this.error.set('Les informations de santé ne sont pas encore chargées. Patientez ou réessayez le chargement.'); return; }
        changes.healthNotes = health;
      }
      if (this.dateOfBirth && this.dateOfBirth !== (existing.dateOfBirth ?? '')) changes.dateOfBirth = this.dateOfBirth;
      if (!Object.keys(changes).length) { this.error.set(null); this.updated.emit(existing); return; }
    }
    const profile: StudentProfile = { firstName, lastName, ...(this.healthNotes.trim() ? {healthNotes:this.healthNotes.trim()} : {}), ...(this.dateOfBirth ? { dateOfBirth: this.dateOfBirth } : {}), ...civil };
    if (!existing && this.deferred()) { this.error.set(null); this.prepared.emit(profile); return; }
    this.saving.set(true); this.busyChange.emit(true); this.error.set(null);
    const request = existing
      ? this.api.updateStudent(this.establishmentId(), existing.id, changes)
      : this.api.createStudent(this.establishmentId(), profile);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (student) => {
        this.saving.set(false); this.busyChange.emit(false);
        if (existing) { this.updated.emit(student); }
        else { this.firstName = ''; this.lastName = ''; this.dateOfBirth = ''; this.healthNotes = ''; this.gender = ''; this.placeOfBirth = ''; this.nationalStudentNumber = ''; this.created.emit(student); }
      },
      error: (error: unknown) => { this.saving.set(false); this.busyChange.emit(false); this.error.set(error instanceof HttpErrorResponse && error.status === 404 ? 'Cet établissement est absent ou inaccessible.' : error instanceof HttpErrorResponse && error.error?.code === 'NATIONAL_STUDENT_NUMBER_TAKEN' ? 'Ce matricule national est déjà porté par un autre élève de l’établissement.' : apiError(error)); }
    });
  }
}
