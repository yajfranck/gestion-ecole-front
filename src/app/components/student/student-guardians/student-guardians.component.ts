import { Component, computed, DestroyRef, inject, input, OnInit, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, concatMap, EMPTY, from, tap, throwError } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { Guardian, GUARDIAN_CONFLICT_MESSAGES, GuardianConflictCode, GuardianLink, LinkGuardianRequest, validMobile } from '../../../models/guardian/guardian.model';
import { Student } from '../../../models/student/student.model';
import { EnrollmentContextService } from '../../../service/enrollment-context-service/enrollment-context.service';
import { GuardianService } from '../../../service/guardian-service/guardian.service';
import { StudentService } from '../../../service/student-service/student.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { FormModalComponent } from '../../../shared/form-modal/form-modal.component';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { GuardianContactEditorComponent } from '../guardian-contact-editor/guardian-contact-editor.component';
import { GuardianFormComponent } from '../guardian-form/guardian-form.component';
import { GUARDIAN_INVITATION_NOT_SENT, invitationNotSent } from '../../../shared/invitation-error';
import { subscriptionError } from '../../../shared/subscription-error';

@Component({
  selector: 'app-student-guardians',
  imports: [GuardianContactEditorComponent, FormModalComponent, PermissionDirective, GuardianFormComponent],
  templateUrl: './student-guardians.component.html',
  styleUrl: './student-guardians.component.css'
})
export class StudentGuardiansComponent implements OnInit {
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirmation = inject(ConfirmationDialogService);
  protected readonly access = inject(WorkspaceAccessService);
  private readonly guardianService = inject(GuardianService);
  private readonly studentService = inject(StudentService);
  private readonly context = inject(EnrollmentContextService, { optional: true });
  private readonly editor = viewChild(GuardianFormComponent);
  readonly establishmentId = input.required<string>();
  readonly studentId = input.required<string>();
  readonly readOnly = input(false);
  readonly embedded = input(false);
  readonly initialGuardian = input<LinkGuardianRequest | null>(null);
  readonly initialGuardians = input<LinkGuardianRequest[] | null>(null);
  readonly guardiansLoaded = output<Guardian[]>();
  /** `null` : tuteur enregistré, mais son e-mail d'invitation n'est pas parti et le serveur n'a pas renvoyé sa fiche. */
  readonly guardianLinked = output<GuardianLink | null>();
  readonly busyChange = output<boolean>();
  readonly draftsChanged = output<void>();
  readonly continued = output<void>();
  protected readonly student = signal<Student | null>(null);
  protected readonly guardians = signal<Guardian[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly isLinking = signal(false);
  protected readonly unlinkingId = signal<string | null>(null);
  /** Tuteur dont l'e-mail d'activation est en cours d'envoi. */
  protected readonly invitingId = signal<string | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);
  protected readonly invitationWarning = signal<string | null>(null);
  protected readonly initialValues = computed(() => this.initialGuardians() ?? (this.initialGuardian() ? [this.initialGuardian()!] : []));

  constructor() {
    this.toast.connect(this.successMessage, 'success');
  }

  snapshots(): LinkGuardianRequest[] { return this.editor()?.snapshot() ?? this.initialValues(); }
  snapshot(): LinkGuardianRequest { return this.snapshots()[0] ?? { firstName: '', lastName: '', email: '' }; }
  canContinue(): boolean { return !!this.editor() && !this.isLoading() && !this.isLinking() && !this.unlinkingId(); }
  saveAndContinue(): void { if (!this.readOnly()) this.editor()?.submit(); }
  ngOnInit(): void { this.load(); }

  protected onContactUpdated(guardian: Guardian): void {
    this.guardians.update(items=>items.map(item=>item.id===guardian.id?guardian:item));
    this.context?.setGuardians(this.establishmentId(),this.studentId(),this.guardians());
    this.guardiansLoaded.emit(this.guardians());
  }
  protected load(): void {
    this.isLoading.set(true); this.busyChange.emit(true); this.loadError.set(null);
    const student = this.context?.getStudent(this.establishmentId(), this.studentId()) ?? this.studentService.getStudent(this.establishmentId(), this.studentId());
    student.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: student => {
        this.student.set(student);
        if (!this.access.hasPermission('can_guardian_read', this.establishmentId())) { this.isLoading.set(false); this.busyChange.emit(false); this.guardiansLoaded.emit([]); return; }
        const guardians = this.context?.getGuardians(this.establishmentId(), this.studentId()) ?? this.guardianService.getGuardians(this.establishmentId(), this.studentId());
        guardians.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: guardians => { this.guardians.set(guardians); this.isLoading.set(false); this.busyChange.emit(false); this.guardiansLoaded.emit(guardians); },
          error: (error: unknown) => this.failLoad(error)
        });
      },
      error: (error: unknown) => this.failLoad(error)
    });
  }

  protected link(requests: LinkGuardianRequest[]): void {
    if (this.readOnly() || this.isLinking() || this.isLoading() || this.unlinkingId()) return;
    if (!requests.length) { if (this.guardians().length) this.continued.emit(); return; }
    if (!this.access.hasPermission('can_guardian_link', this.establishmentId())) return;
    this.isLinking.set(true); this.busyChange.emit(true); this.actionError.set(null); this.successMessage.set(null);
    this.invitationWarning.set(null);
    let saved = 0;
    let unsent = 0;
    // L’API accepte un tuteur par requête. Une réussite partielle reste acquise et ne sera pas rejouée.
    from(requests).pipe(
      concatMap(request => this.guardianService.linkGuardian(this.establishmentId(), this.studentId(), request).pipe(tap(link => {
        this.updateGuardians([...this.guardians().filter(guardian => guardian.id !== link.guardian.id), link.guardian]);
        this.editor()?.accept(link.guardian);
        this.guardianLinked.emit(link);
        saved++;
      }), catchError((error: unknown) => {
        if (!invitationNotSent(error)) return throwError(() => error);
        this.editor()?.accept(request);
        this.guardianLinked.emit(null);
        unsent++;
        return EMPTY;
      }))),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      complete: () => {
        if (this.destroyRef.destroyed) return;
        this.isLinking.set(false); this.busyChange.emit(false);
        if (saved) this.successMessage.set(saved === 1 ? 'Le tuteur a été enregistré.' : `${saved} tuteurs ont été enregistrés.`);
        if (unsent) this.warnUnsent();
        this.continued.emit();
      },
      error: (error: unknown) => {
        this.isLinking.set(false); this.busyChange.emit(false); this.actionError.set(this.errorMessage(error));
        if (unsent) this.warnUnsent();
        if (saved) this.toast.success(`${saved} tuteur(s) enregistré(s). Les lignes restantes sont conservées.`);
      }
    });
  }

  /** La fiche existe : la relire affiche « Renvoyer l'e-mail d'activation » au lieu d'une nouvelle saisie. */
  private warnUnsent(): void {
    this.invitationWarning.set(GUARDIAN_INVITATION_NOT_SENT);
    this.toast.warning(GUARDIAN_INVITATION_NOT_SENT);
    if (!this.access.hasPermission('can_guardian_read', this.establishmentId())) return;
    this.guardianService.getGuardians(this.establishmentId(), this.studentId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: guardians => this.updateGuardians(guardians),
      error: (error: unknown) => this.toast.error(this.errorMessage(error))
    });
  }

  protected unlink(guardian: Guardian): void {
    if (this.readOnly() || !this.access.hasPermission('can_guardian_unlink', this.establishmentId()) || this.unlinkingId() || this.isLinking() || this.isLoading()) return;
    this.confirmation.confirm(`Retirer ${guardian.firstName} ${guardian.lastName} des tuteurs de cet élève ?`, () => {
      if (this.destroyRef.destroyed || this.readOnly() || this.unlinkingId() || this.isLinking() || this.isLoading() || !this.access.hasPermission('can_guardian_unlink', this.establishmentId())) return;
      this.unlinkingId.set(guardian.id); this.busyChange.emit(true); this.actionError.set(null); this.successMessage.set(null);
      this.guardianService.unlinkGuardian(this.establishmentId(), this.studentId(), guardian.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.unlinkingId.set(null); this.busyChange.emit(false);
          this.updateGuardians(this.guardians().filter(item => item.id !== guardian.id));
          this.successMessage.set('Le lien avec ce tuteur a été retiré.');
        },
        error: (error: unknown) => { this.actionError.set(this.errorMessage(error)); this.unlinkingId.set(null); this.busyChange.emit(false); }
      });
    });
  }

  protected resendInvitation(guardian: Guardian): void {
    if (this.invitingId() || !this.access.hasPermission('can_guardian_link', this.establishmentId())) return;
    this.confirmation.confirm(`Renvoyer l’e-mail d’activation à ${guardian.email} ? Le lien envoyé précédemment ne fonctionnera plus.`, () => {
      if (this.destroyRef.destroyed || this.invitingId()) return;
      this.invitingId.set(guardian.id); this.successMessage.set(null);
      this.guardianService.resendInvitation(this.establishmentId(), this.studentId(), guardian.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: link => {
          this.invitingId.set(null);
          this.updateGuardians(this.guardians().map(item => item.id === guardian.id ? link.guardian : item));
          this.successMessage.set(link.accessStatus === 'INVITATION_SENT'
            ? `E-mail d’activation envoyé à ${link.guardian.email}. Le lien est valable 48 heures.`
            : 'Un compte existait déjà à cette adresse : l’accès parent est actif, sans nouvel e-mail.');
        },
        error: (error: unknown) => {
          this.invitingId.set(null);
          if (invitationNotSent(error)) this.toast.warning(GUARDIAN_INVITATION_NOT_SENT);
          else this.toast.error(this.invitationError(error));
        }
      });
    }, 'Renvoyer l’e-mail d’activation');
  }

  /** Compte absent, ou compte sans e-mail dont l'école corrige le numéro. */
  protected canOpenPhone(guardian: Guardian): boolean { return validMobile(guardian.phone) && (guardian.accountActive === false || guardian.accountActive === true && !guardian.email); }

  protected openPhoneAccess(guardian: Guardian): void {
    if (this.invitingId() || !this.access.hasPermission('can_guardian_link', this.establishmentId())) return;
    this.confirmation.confirm(`Autoriser ${guardian.firstName} ${guardian.lastName} à se connecter avec le ${guardian.phone} ? Vérifiez ce numéro : son titulaire verra le dossier des enfants liés.`, () => {
      if (this.destroyRef.destroyed || this.invitingId()) return;
      this.invitingId.set(guardian.id); this.successMessage.set(null);
      this.guardianService.openPhoneAccess(this.establishmentId(), this.studentId(), guardian.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: updated => {
          this.invitingId.set(null);
          this.updateGuardians(this.guardians().map(item => item.id === guardian.id ? updated : item));
          this.successMessage.set('Accès par téléphone ouvert. Le parent en est informé par SMS.');
        },
        error: (error: unknown) => { this.invitingId.set(null); this.toast.error(this.invitationError(error)); }
      });
    }, 'Ouvrir l’accès par téléphone');
  }

  private invitationError(error: unknown): string {
    const code = error instanceof HttpErrorResponse && (error.status === 409 || error.status === 503) ? (error.error as { code?: GuardianConflictCode } | null)?.code : undefined;
    return (code && GUARDIAN_CONFLICT_MESSAGES[code]) ?? this.errorMessage(error);
  }

  private updateGuardians(guardians: Guardian[]): void {
    this.context?.setGuardians(this.establishmentId(), this.studentId(), guardians);
    this.guardians.set(guardians); this.guardiansLoaded.emit(guardians);
  }
  private failLoad(error: unknown): void { this.loadError.set(this.errorMessage(error)); this.isLoading.set(false); this.busyChange.emit(false); this.guardiansLoaded.emit([]); }
  private errorMessage(error: unknown): string {
    const subscription = subscriptionError(error);
    if (subscription) return subscription;
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) return 'Vérifiez le prénom, le nom, l’adresse e-mail ou le numéro de mobile du tuteur.';
      if (error.status === 403) return 'Votre compte ne dispose pas de l’autorisation nécessaire pour cette opération.';
      if (error.status === 404) return 'L’élève, le tuteur ou ce lien est absent, désactivé ou inaccessible dans cet établissement.';
      if (error.status === 409) return 'Ce tuteur est déjà lié à cet élève ou son adresse e-mail est en conflit avec une autre identité. Vérifiez les liens existants et l’adresse saisie.';
      if (error.status === 503) return 'L’envoi de l’invitation est momentanément indisponible. Réessayez plus tard.';
    }
    return 'Impossible de charger ou d’enregistrer ces informations. Vérifiez le serveur puis réessayez.';
  }
}
