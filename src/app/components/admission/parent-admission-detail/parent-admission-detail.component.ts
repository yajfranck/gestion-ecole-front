import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, EMPTY, Observable, Subscription } from 'rxjs';
import { AuthService } from '../../../core/auth.service';
import { ADMISSION_STATUS, AdmissionDetail, AdmissionDocument, AdmissionDocumentType } from '../../../models/admission/admission.model';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { MoneyPipe } from '../../../shared/money/money.pipe';
import { ADMISSION_FILE_ACCEPT, admissionError, admissionFileError } from '../../../shared/admission-error';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { AdmissionFormComponent } from '../admission-form/admission-form.component';

/** Dossier d'un enfant : pièces, envoi, réponse de l'école et invitation. */
@Component({
  selector: 'app-parent-admission-detail',
  imports: [DatePipe, RouterLink, DialogComponent, AdmissionFormComponent, MoneyPipe],
  templateUrl: './parent-admission-detail.component.html',
  styleUrl: './parent-admission-detail.component.css'
})
export class ParentAdmissionDetailComponent {
  private readonly api = inject(AdmissionService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly files = inject(FileDownloadService);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap);
  private readonly id = computed(() => this.params()?.get('requestId') ?? '');
  protected readonly accept = ADMISSION_FILE_ACCEPT;
  protected readonly detail = signal<AdmissionDetail | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly editing = signal(false);
  protected readonly status = computed(() => ADMISSION_STATUS[this.detail()?.request.status ?? 'DRAFT']);
  protected readonly editable = computed(() => ['DRAFT', 'CHANGES_REQUESTED'].includes(this.detail()?.request.status ?? ''));
  protected readonly withdrawable = computed(() => this.editable() || this.detail()?.request.status === 'SUBMITTED');
  /** Pièces demandées, puis celles déjà envoyées que l'école ne demande plus. */
  protected readonly pieces = computed(() => {
    const detail = this.detail();
    if (!detail) return [];
    const asked = detail.file.documentTypes.map(type => ({ type, current: true, documents: detail.documents.filter(item => item.documentTypeId === type.id) }));
    const others = detail.documents.filter(item => !asked.some(piece => piece.type.id === item.documentTypeId));
    return [...(this.editable() ? asked : asked.filter(piece => piece.documents.length)),
      ...others.map(item => ({ type: { id: item.id, label: item.label, instructions: null, required: false } as AdmissionDocumentType, current: false, documents: [item] }))];
  });
  protected readonly missing = computed(() => this.editable() ? this.pieces().filter(piece => piece.type.required && !piece.documents.length).length : 0);
  protected readonly classMissing = computed(() => {
    const detail = this.detail();
    return !!detail && this.editable() && !detail.classes.some(item => item.id === detail.request.requestedClassId);
  });
  private request?: Subscription;

  constructor() {
    effect(() => { this.id(); untracked(() => { this.detail.set(null); this.load(); }); });
  }

  protected load(): void {
    this.request?.unsubscribe();
    this.error.set(null);
    this.request = this.api.findMine(this.id()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: detail => this.detail.set(detail),
      error: (error: unknown) => { this.detail.set(null); this.error.set(admissionError(error)); }
    });
  }

  protected upload(type: AdmissionDocumentType, input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file || !type.id) return;
    const invalid = admissionFileError(file);
    if (invalid) { this.toast.error(invalid); return; }
    this.run(this.api.upload(this.id(), type.id, file), 'Fichier ajouté.');
  }

  protected remove(document: AdmissionDocument): void {
    this.confirmation.confirm(`Supprimer « ${document.fileName} » ?`, () => this.run(this.api.removeDocument(this.id(), document.id), 'Fichier supprimé.'), 'Supprimer le fichier');
  }

  protected download(document: AdmissionDocument): void {
    this.api.downloadMine(this.id(), document.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => this.files.save(blob, document.fileName),
      error: (error: unknown) => this.toast.error(admissionError(error))
    });
  }

  protected submit(): void {
    if (!this.missing() && !this.classMissing()) this.run(this.api.submit(this.id()), 'Dossier envoyé à l’école.');
  }

  protected withdraw(): void {
    this.confirmation.confirm('Retirer cette demande ? Les fichiers envoyés seront supprimés.', () => this.run(this.api.withdraw(this.id()), 'Demande retirée.'), 'Retirer la demande');
  }

  protected acceptInvitation(): void {
    this.run(this.api.acceptInvitation(this.id()), 'Invitation acceptée. Vous avez maintenant accès à l’école.', () => {
      // L'école rejoint la session : sans cela, ses pages resteraient refusées jusqu'au prochain renouvellement.
      this.auth.refreshSession().pipe(catchError(() => EMPTY), takeUntilDestroyed(this.destroyRef)).subscribe();
      void this.router.navigate(['/parent/children']);
    });
  }

  protected edited(detail: AdmissionDetail): void {
    this.editing.set(false);
    this.detail.set(detail);
    this.toast.success('Informations enregistrées.');
  }

  private run(call: Observable<unknown>, message: string, done: () => void = () => this.load()): void {
    if (this.busy()) return;
    this.busy.set(true);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.busy.set(false); this.toast.success(message); done(); },
      error: (error: unknown) => { this.busy.set(false); this.toast.error(admissionError(error)); }
    });
  }
}
