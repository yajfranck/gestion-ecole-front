import { STUDENT_REINTEGRATION_MESSAGE } from '../../../shared/api-error';
import { afterNextRender, Component, computed, DestroyRef, effect, HostListener, inject, Injector, input, OnDestroy, output, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FEATURE_PERMISSIONS } from '../../../core/feature-permissions';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { EnrollmentDraft, EnrollmentIdentity } from '../../../models/enrollment/enrollment-draft.model';
import { Enrollment, isActiveEnrollment } from '../../../models/enrollment/enrollment.model';
import { Guardian, LinkGuardianRequest } from '../../../models/guardian/guardian.model';
import { SchoolClass } from '../../../models/school-class/school-class.model';
import { Student, StudentProfile } from '../../../models/student/student.model';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { EnrollmentDraftService } from '../../../service/enrollment-draft-service/enrollment-draft.service';
import { EnrollmentContextService } from '../../../service/enrollment-context-service/enrollment-context.service';
import { FeeCollectionService } from '../../../service/fee-collection-service/fee-collection.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { PendingChangesService } from '../../../shared/pending-changes.service';
import { GuardianFormComponent } from '../../student/guardian-form/guardian-form.component';
import { StudentFormComponent } from '../../student/student-form/student-form.component';
import { StudentGuardiansComponent } from '../../student/student-guardians/student-guardians.component';
import { EnrollmentFormComponent } from '../enrollment-form/enrollment-form.component';
import { StudentAutocompleteComponent } from '../../../shared/student-autocomplete/student-autocomplete.component';
import { StepperComponent, StepperStep } from '../../../shared/stepper/stepper.component';

@Component({
  selector: 'app-enrollment-journey',
  imports: [GuardianFormComponent, StudentFormComponent, StudentGuardiansComponent, EnrollmentFormComponent, StepperComponent, StudentAutocompleteComponent],
  providers: [EnrollmentContextService],
  templateUrl: './enrollment-journey.component.html',
  styleUrl: './enrollment-journey.component.css'
})
export class EnrollmentJourneyComponent implements OnDestroy {
  protected readonly reintegrationMessage = STUDENT_REINTEGRATION_MESSAGE;
  protected readonly access = inject(WorkspaceAccessService);
  private readonly drafts = inject(EnrollmentDraftService);
  private readonly context = inject(EnrollmentContextService);
  private readonly admissions = inject(AdmissionService);
  private readonly collections = inject(FeeCollectionService);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly injector = inject(Injector);
  private readonly pending = inject(PendingChangesService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly students = input<Student[]>([]);
  readonly classes = input<SchoolClass[]>([]);
  readonly enrollments = input<Enrollment[]>([]);
  readonly draft = input<EnrollmentDraft | null>(null);
  readonly initialStudentId = input('');
  readonly initialClassId = input('');
  readonly initialClassroomId = input('');
  readonly created = output<Enrollment>();
  readonly studentSaved = output<Student>();
  /** Une créance vient d'être ouverte : la liste d'encaissement affichée derrière doit être relue. */
  readonly chargesOpened = output<void>();
  readonly closed = output<void>();
  readonly saving = signal(false);
  protected readonly step = signal(1);
  protected readonly student = signal<Student | null>(null);
  protected readonly mode = signal<'new' | 'existing'>('new');
  /** Identité validée d'un nouvel élève : rien n'est enregistré avant son affectation à une classe. */
  protected readonly newStudent = signal<StudentProfile | null>(null);
  /** Nouvel élève créé et inscrit ; il ne reste qu'à lier ses tuteurs. */
  protected readonly enrolledNew = signal<Enrollment | null>(null);
  protected readonly canCreate = computed(() => this.access.allows(FEATURE_PERMISSIONS.newStudent, this.establishmentId()));
  protected readonly canLinkGuardian = computed(() => this.access.hasPermission('can_guardian_link', this.establishmentId()));
  private readonly identified = computed(() => !!this.student() || !!this.newStudent());
  protected readonly guardianReady = signal(false);
  protected readonly guardianPending = signal(false);
  /** Parent invité seulement après le premier paiement : l'inscription se fait alors sans tuteur rattaché. */
  protected readonly awaitedParent = signal<string | null>(null);
  protected readonly identityPending = signal(false);
  protected readonly storageError = signal<string | null>(null);
  /** Brouillon repris sans les informations de santé saisies : elles ne sont jamais gardées sur l'appareil. */
  protected readonly healthNotesOmitted = signal(false);
  protected readonly identityInitial = signal<EnrollmentIdentity | null>(null);
  protected readonly guardiansInitial = signal<LinkGuardianRequest[]>([]);
  protected readonly selectionInitial = signal<EnrollmentDraft['selection'] | null>(null);
  protected readonly unavailable = signal(false);
  protected readonly existing = signal<Student | null>(null);
  private currentDraft: EnrollmentDraft | null = null;
  private completed = false;
  private restoreStep = 1;
  private guardiansSent = false;
  private readonly identityForm = viewChild(StudentFormComponent);
  private readonly guardianForm = viewChild(StudentGuardiansComponent);
  private readonly newGuardianForm = viewChild(GuardianFormComponent);
  private readonly enrollmentForm = viewChild(EnrollmentFormComponent);
  protected readonly isFinalStep = computed(() => this.step() === 3 && this.enrollmentForm()?.isLastStep() === true);
  /** Seul un dossier déjà enregistré peut être mis en pause. */
  protected readonly canPause = computed(() => !!this.student() && !this.enrolledNew() && !this.isFinalStep());
  protected readonly steps = computed<StepperStep[]>(() => [
    { label: 'Identité de l’élève', disabled: this.saving() || !!this.enrolledNew() },
    { label: 'Parent ou tuteur', disabled: this.saving() || !this.identified() || this.identityPending() },
    { label: 'Classe et frais', disabled: this.saving() || !!this.enrolledNew() || !this.identified() || this.identityPending() || !this.guardianReady() || this.guardianPending() }
  ]);
  protected readonly journeyStudents = computed(() => {
    const selected = this.student();
    return selected ? [selected, ...this.students().filter(student => student.id !== selected.id)] : this.students();
  });

  constructor() {
    effect(() => {
      const draft = this.draft();
      const establishmentId = this.establishmentId();
      const academicYearId = this.academicYearId();
      untracked(() => {
        this.context.clear();
        this.currentDraft = draft ? structuredClone(draft) : this.drafts.create(establishmentId, academicYearId);
        if (!draft) {
          this.currentDraft.selection.schoolClassId = this.initialClassId();
          this.currentDraft.selection.classroomId = this.initialClassroomId();
        }
        this.restoreStep = this.currentDraft.step;
        this.healthNotesOmitted.set(this.currentDraft.healthNotesOmitted === true && this.currentDraft.identity.healthNotes == null);
        this.identityInitial.set(this.currentDraft.identity);
        this.guardiansInitial.set(this.currentDraft.guardians?.length ? this.currentDraft.guardians : [this.currentDraft.guardian]);
        this.guardianPending.set(this.guardiansInitial().some(guardian => !!(guardian.firstName.trim() || guardian.lastName.trim() || guardian.email.trim() || guardian.phone?.trim())));
        this.selectionInitial.set(this.currentDraft.selection);
        this.newStudent.set(null);
        this.enrolledNew.set(null);
        this.mode.set(this.canCreate() ? 'new' : 'existing');
        const id = this.currentDraft.studentId || this.initialStudentId();
        if (id) {
          const student = this.students().find(student => student.id === id && student.enabled && student.establishmentId === establishmentId);
          if (student && !this.departed(student) && !this.enrolled(id)) {
            this.student.set(student);
            this.context.setStudent(student);
            this.currentDraft.studentId = student.id;
            if (!draft?.studentId || draft.step !== 1 || !this.access.hasPermission('can_student_update', establishmentId)) {
              this.currentDraft.identity = { firstName: student.firstName, lastName: student.lastName };
            }
            if (!this.access.hasPermission('can_student_health_read', establishmentId)) delete this.currentDraft.identity.healthNotes;
            this.identityInitial.set(structuredClone(this.currentDraft.identity));
            this.step.set(draft?.step === 1 ? 1 : 2);
            this.persist();
            this.openCharges(this.currentDraft.selection.schoolClassId);
          }
          else { this.unavailable.set(true); this.mode.set('existing'); }
        }
      });
    });
  }

  /** Un élève transféré ou sorti doit être réintégré avant toute inscription : le serveur la refuserait. */
  protected departed(student: Student): boolean { return student.status === 'TRANSFERRED' || student.status === 'LEFT'; }

  protected enrolled(id: string): boolean { return this.enrollments().some(enrollment => enrollment.studentId === id && isActiveEnrollment(enrollment)); }

  protected switchMode(mode: 'new' | 'existing'): void {
    if (this.saving()) return;
    this.persist();
    if (this.currentDraft) this.identityInitial.set(structuredClone(this.currentDraft.identity));
    this.newStudent.set(null);
    this.mode.set(mode);
  }

  protected chooseExisting(): void {
    const student = this.existing();
    if (!student || !student.enabled || student.establishmentId !== this.establishmentId() || this.enrolled(student.id) || this.departed(student)) return;
    this.acceptStudent(student);
    this.openCharges(this.currentDraft?.selection.schoolClassId);
    this.persist();
  }

  protected onIdentityPrepared(profile: StudentProfile): void {
    this.persist();
    this.newStudent.set(profile);
    this.navigate(2);
  }

  protected onGuardiansPrepared(guardians: LinkGuardianRequest[]): void {
    this.persist();
    if (this.currentDraft) this.currentDraft.guardians = guardians;
    this.guardianReady.set(true);
    this.navigate(3);
  }

  /** Les frais d'un dossier existant sont dus dès l'ouverture du parcours : l'élève figure à l'encaissement sans en attendre la fin. */
  protected openCharges(schoolClassId?: string): void {
    const student = this.student(), school = this.establishmentId();
    if (!student || !this.access.hasPermission('can_enrollment_create', school) || !this.access.moduleEnabled(school, 'TUITION')) return;
    // Jamais interrompue par la fermeture de la fenêtre.
    this.collections.openCharges(school, this.academicYearId(), student.id, schoolClassId || undefined).subscribe({
      next: ({ chargesCreated }) => {
        if (!chargesCreated) return;
        this.toast.info('Frais à régler : l’élève figure maintenant dans Finances › Encaissement.');
        if (!this.destroyRef.destroyed) this.chargesOpened.emit();
      },
      error: () => this.toast.warning('Les frais n’ont pas pu être ajoutés à l’encaissement. Rouvrez cette inscription pour réessayer.')
    });
  }

  protected acceptStudent(student: Student): void {
    this.student.set(student);
    this.context.setStudent(student);
    this.studentSaved.emit(student);
    this.unavailable.set(false);
    if (this.currentDraft) {
      this.currentDraft.studentId = student.id;
      delete this.currentDraft.healthNotesOmitted;
      this.currentDraft.identity = { firstName: student.firstName, lastName: student.lastName };
    }
    this.identityInitial.set({ firstName: student.firstName, lastName: student.lastName });
    this.identityPending.set(false);
    this.healthNotesOmitted.set(false);
    this.guardianReady.set(false);
    this.step.set(2);
    this.persist();
  }

  protected onStudentUpdated(student: Student): void {
    const previous = this.student();
    if (previous && (previous.firstName !== student.firstName || previous.lastName !== student.lastName || (previous.dateOfBirth ?? '') !== (student.dateOfBirth ?? ''))) this.toast.success('L’identité de l’élève a été mise à jour.');
    this.acceptStudent(student);
  }

  protected onGuardians(guardians: Guardian[]): void {
    if (this.enrolledNew()) {
      if (this.guardiansSent) return;
      this.guardiansSent = true;
      afterNextRender(() => this.guardianForm()?.saveAndContinue(), { injector: this.injector });
      return;
    }
    this.awaitedParent.set(null);
    this.guardianReady.set(guardians.length > 0);
    if (guardians.length) { this.resumeFinalStep(); return; }
    const student = this.student();
    if (!student || !this.access.hasPermission('can_guardian_read', this.establishmentId())) return;
    this.admissions.pending(this.establishmentId(), student.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: pending => {
        if (!pending.awaitingPayment || this.student()?.id !== student.id || this.step() !== 2 || this.guardianReady()) return;
        this.awaitedParent.set(pending.guardianName);
        this.guardianReady.set(true);
        this.resumeFinalStep();
      },
      // Sans réponse, la règle habituelle s'applique : un tuteur est demandé.
      error: () => undefined
    });
  }

  private resumeFinalStep(): void {
    if (this.restoreStep === 3 && !this.guardianPending()) {
      this.restoreStep = 1;
      this.step.set(3);
      this.persist();
    }
  }

  protected onGuardianLinked(): void {
    this.awaitedParent.set(null);
    this.guardianReady.set(true);
    this.guardianPending.set(false);
    this.persist();
  }

  protected onGuardiansContinued(): void {
    const enrollment = this.enrolledNew();
    if (enrollment) { this.finish(enrollment); return; }
    this.persist();
    this.navigate(3);
  }

  protected previous(): void {
    if (this.saving() || this.enrolledNew()) return;
    if (this.step() === 3 && this.enrollmentForm()?.previous()) { this.persist(); return; }
    this.navigate(this.step() - 1);
  }

  protected canContinue(): boolean {
    if (this.saving()) return false;
    if (this.step() === 1) return !!this.student() || (this.mode() === 'new' ? this.canCreate() : !!this.existing() && !this.enrolled(this.existing()!.id) && !this.departed(this.existing()!));
    if (this.step() === 2 && !this.student()) return !!this.newStudent();
    if (this.step() === 2) return this.guardianForm()?.canContinue() ?? false;
    return this.enrollmentForm()?.canContinue() ?? false;
  }

  protected saveAndContinue(): void {
    if (!this.canContinue()) return;
    if (this.step() === 1) {
      if (this.identityForm()) this.identityForm()!.submit();
      else if (this.student()) this.navigate(2);
      else this.chooseExisting();
    } else if (this.step() === 2 && !this.student()) {
      // Sans le droit de lier un tuteur, un collègue le fera depuis la fiche de l'élève inscrit.
      if (this.canLinkGuardian()) this.newGuardianForm()?.submit(); else this.onGuardiansPrepared([]);
    } else if (this.step() === 2) {
      this.persist();
      if (this.awaitedParent() && !this.guardianPending()) this.navigate(3);
      else this.guardianForm()?.saveAndContinue();
    }
    else this.enrollmentForm()?.continue();
  }

  protected navigate(step: number): void {
    if (step < 1 || step > 3 || step === this.step() || this.saving() || this.enrolledNew() || (step > 1 && !this.identified()) || (step === 3 && (!this.guardianReady() || this.guardianPending()))) return;
    this.persist();
    if (step > 1 && this.identityPending()) return;
    this.restoreStep = 1;
    if (step === 1) this.identityInitial.set(structuredClone(this.currentDraft!.identity));
    if (step === 2) {
      this.guardiansInitial.set(structuredClone(this.currentDraft!.guardians ?? [this.currentDraft!.guardian]));
      this.guardianReady.set(false);
    }
    this.step.set(step);
    if (step === 3) this.selectionInitial.set(structuredClone(this.currentDraft!.selection));
    this.persist();
    // L'étape quittée efface l'alerte de saisie non enregistrée en se fermant : la rétablir pour un nouvel élève.
    if (!this.student()) afterNextRender(() => this.persist(), { injector: this.injector });
  }

  protected onBusy(busy: boolean): void { this.saving.set(busy); this.pending.saving.set(busy); }
  protected onProgress(): void { this.persist(); }

  @HostListener('input')
  @HostListener('change')
  protected trackChanges(): void {
    // Une saisie modifiée est à valider de nouveau avant l'étape suivante.
    if (!this.student()) {
      if (this.step() === 1) this.newStudent.set(null);
      if (this.step() <= 2) this.guardianReady.set(false);
    }
    this.persist();
  }

  private hasContent(): boolean {
    return !!this.currentDraft && (!!this.currentDraft.studentId || !!this.currentDraft.identity.firstName.trim() || !!this.currentDraft.identity.lastName.trim() || !!this.currentDraft.identity.dateOfBirth
      || !!this.currentDraft.identity.healthNotes || !!this.currentDraft.guardian.email.trim());
  }

  private persist(): boolean {
    if (this.completed) return true;
    if (!this.currentDraft || this.destroyRef.destroyed) return false;
    if (this.step() === 1) this.currentDraft.identity = this.identityForm()?.snapshot() ?? this.currentDraft.identity;
    const student = this.student();
    this.identityPending.set(!!student && (this.currentDraft.identity.firstName.trim() !== student.firstName || this.currentDraft.identity.lastName.trim() !== student.lastName || this.currentDraft.identity.healthNotes != null || this.currentDraft.identity.gender != null || this.currentDraft.identity.dateOfBirth != null));
    const guardians = this.step() === 2 ? this.guardianForm()?.snapshots() ?? this.newGuardianForm()?.snapshot() : undefined;
    if (guardians) {
      this.currentDraft.guardians = guardians;
      this.currentDraft.guardian = guardians[0] ?? { firstName: '', lastName: '', email: '' };
      this.guardianPending.set(!!student && guardians.some(guardian => !!(guardian.firstName.trim() || guardian.lastName.trim() || guardian.email.trim() || guardian.phone?.trim())));
    }
    const selection = this.step() === 3 ? this.enrollmentForm()?.snapshot() : undefined;
    if (selection) this.currentDraft.selection = selection;
    this.currentDraft.step = this.step();
    if (!this.hasContent()) { this.pending.dirty.set(false); return true; }
    // Sans dossier élève, rien n'est écrit, pas même sur l'appareil : la saisie vit dans la fenêtre.
    if (!this.currentDraft.studentId) { this.storageError.set(null); this.pending.dirty.set(true); return true; }
    const saved = this.drafts.save(this.currentDraft);
    this.storageError.set(saved ? null : 'La sauvegarde sur cet appareil est indisponible. Gardez cette fenêtre ouverte pour ne pas perdre la saisie en cours. Les étapes déjà validées restent enregistrées.');
    // Les informations de santé restent en mémoire : quitter la page sans prévenir les perdrait.
    this.pending.dirty.set(!saved || this.hasUnsavedHealth());
    return saved;
  }

  private hasUnsavedHealth(): boolean { return !this.completed && this.currentDraft?.identity.healthNotes != null; }

  saveAndClose(): void {
    if (this.saving()) return;
    const enrollment = this.enrolledNew();
    if (enrollment) {
      this.toast.warning('L’élève est inscrit, mais ses tuteurs ne sont pas tous enregistrés. Ajoutez-les depuis sa fiche.');
      this.finish(enrollment);
      return;
    }
    if (!this.persist()) return;
    if (!this.student() && this.pending.dirty()) {
      this.confirmation.confirm('Abandonner cette inscription ? L’élève n’est pas enregistré tant qu’il n’est pas affecté à une classe.', () => {
        this.pending.dirty.set(false);
        this.closed.emit();
      }, 'Abandonner');
      return;
    }
    if (this.hasContent() && this.hasUnsavedHealth()) this.toast.warning('Parcours enregistré, sauf les informations de santé : vous devrez les ressaisir à la reprise.');
    else if (this.hasContent()) this.toast.info('Parcours enregistré. Reprenez-le depuis Élèves, avec « Inscrire » sur la ligne de l’élève.');
    this.pending.dirty.set(false);
    this.closed.emit();
  }

  protected onEnrolled(enrollment: Enrollment): void {
    const profile = this.newStudent();
    if (!profile || this.student()) { this.finish(enrollment); return; }
    // L'inscription est acquise : plus rien à perdre ni à reprendre dans le parcours.
    this.completed = true;
    this.enrolledNew.set(enrollment);
    this.pending.dirty.set(false);
    const guardians = this.canLinkGuardian() ? this.currentDraft?.guardians ?? [] : [];
    // Lecture partagée avec l'étape tuteurs, qui signale elle-même un échec.
    this.context.getStudent(this.establishmentId(), enrollment.studentId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: student => { this.studentSaved.emit(student); if (!guardians.length) this.finish(enrollment); },
      error: () => { if (!guardians.length) this.finish(enrollment); }
    });
    if (!guardians.length) return;
    // Les tuteurs saisis partent sans nouveau clic (`onGuardians`) ; un refus laisse l'étape ouverte pour les corriger.
    this.guardiansInitial.set(structuredClone(guardians));
    this.student.set({ id: enrollment.studentId, establishmentId: this.establishmentId(), studentNumber: '', firstName: profile.firstName, lastName: profile.lastName, enabled: true });
    this.step.set(2);
  }

  protected finish(enrollment: Enrollment): void {
    this.completed = true;
    if (this.currentDraft?.studentId) this.drafts.remove(this.establishmentId(), this.academicYearId(), this.currentDraft.id);
    this.pending.dirty.set(false);
    this.pending.saving.set(false);
    this.saving.set(false);
    this.created.emit(enrollment);
  }

  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent): void {
    if (this.saving() || !this.persist() || this.hasUnsavedHealth() || !this.student() && this.pending.dirty()) { event.preventDefault(); event.returnValue = ''; }
  }

  ngOnDestroy(): void { this.pending.dirty.set(false); this.pending.saving.set(false); }
}
