import { INTL_LOCALE } from '../../../i18n/language';
import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize, Observable, Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { EXAM_RESULTS, EXAM_TYPES, ExamCandidate, ExamSession, ExamStudent, SaveExamSessionRequest, UpdateExamCandidateRequest } from '../../../models/exam/exam.model';
import { SchoolClass } from '../../../models/school-class/school-class.model';
import { TuitionFeeType } from '../../../models/tuition/tuition.model';
import { AcademicYearService } from '../../../service/academic-year-service/academic-year.service';
import { ExamScope, ExamService } from '../../../service/exam-service/exam.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { TuitionService } from '../../../service/tuition-service/tuition.service';
import { apiError, apiErrorCode } from '../../../shared/api-error';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { FormModalComponent } from '../../../shared/form-modal/form-modal.component';
import { TableActionDirective } from '../../../shared/table-actions/table-action.directive';
import { TableActionsComponent } from '../../../shared/table-actions/table-actions.component';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';

const REFUSALS: Record<string, string> = {
  NAME_TAKEN: 'Une session porte déjà ce nom cette année.',
  CANDIDATE_NUMBER_TAKEN: 'Ce numéro est déjà attribué à un autre candidat.',
  SESSION_HAS_CANDIDATES: 'Retirez d’abord les candidats de cette session.',
  DOCUMENT_RECEIVED: 'Une pièce déjà reçue d’un candidat ne peut pas être retirée de la liste.',
  FEE_TYPE_UNAVAILABLE: 'Ce type de frais n’est plus disponible. Choisissez-en un autre.',
  CANDIDATE_HAS_RESULT: 'Ce candidat a un résultat. Remettez-le « En attente » avant de le retirer.'
};
/** Type système suivi quand la session n’en choisit aucun. */
const EXAM_FEE_CODE = 'EXAMEN';
/** Point de départ modifiable : les pièces exigées varient selon l'examen et la délégation. */
const DEFAULT_DOCUMENTS = ['Copie certifiée de l’acte de naissance', 'Photos d’identité', 'Relevé ou diplôme précédent', 'Fiche d’inscription signée'];

@Component({
  selector: 'app-exam-workspace',
  imports: [DatePipe, FormsModule, FormModalComponent, TableActionDirective, TableActionsComponent],
  templateUrl: './exam-workspace.component.html'
})
export class ExamWorkspaceComponent {
  private readonly api = inject(ExamService);
  private readonly years = inject(AcademicYearService);
  private readonly tuition = inject(TuitionService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly downloads = inject(FileDownloadService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly year = inject(WorkspaceContextService).academicYear;
  private readonly scope = computed<ExamScope | null>(() => {
    const year = this.year();
    return year ? { establishmentId: year.establishmentId, academicYearId: year.id } : null;
  }, { equal: (a, b) => a?.academicYearId === b?.academicYearId });
  protected readonly types = EXAM_TYPES;
  protected readonly resultOptions = EXAM_RESULTS;
  protected readonly canWrite = computed(() => this.access.hasPermission('can_exam_write', this.scope()?.establishmentId ?? ''));
  protected readonly canChooseFee = computed(() => this.access.hasPermission('can_tuition_fee_type_read', this.scope()?.establishmentId ?? ''));
  private readonly feeTypes = signal<TuitionFeeType[]>([]);
  protected readonly feeTypeError = signal(false);
  /** Le type déjà choisi reste proposé même désactivé ou si la liste n’a pas pu être chargée. */
  protected readonly feeOptions = computed(() => {
    const form = this.sessionForm();
    const options = this.feeTypes().filter(item => item.enabled && item.code !== EXAM_FEE_CODE).map(({ id, name }) => ({ id, name }));
    return form?.feeTypeId && form.feeTypeName && !options.some(item => item.id === form.feeTypeId) ? [{ id: form.feeTypeId, name: form.feeTypeName }, ...options] : options;
  });
  protected readonly sessions = signal<ExamSession[]>([]);
  protected readonly selected = signal<ExamSession | null>(null);
  protected readonly candidates = signal<ExamCandidate[]>([]);
  protected readonly classes = signal<SchoolClass[]>([]);
  protected readonly eligible = signal<ExamStudent[] | null>(null);
  protected readonly chosen = signal<ReadonlySet<string>>(new Set());
  protected readonly adding = signal(false);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly sessionForm = signal<(SaveExamSessionRequest & { id: string | null; feeTypeName: string | null }) | null>(null);
  protected readonly candidateForm = signal<(UpdateExamCandidateRequest & { id: string; name: string }) | null>(null);
  protected readonly incomplete = signal(false);
  protected readonly rows = computed(() => this.incomplete() ? this.candidates().filter(item => this.missing(item).length) : this.candidates());
  private request?: Subscription;
  private classRequest?: Subscription;
  private feeRequest?: Subscription;

  constructor() {
    effect(() => { const scope = this.scope(); untracked(() => { this.close(); this.sessions.set([]); this.sessionForm.set(null); if (scope) this.load(); }); });
    this.destroyRef.onDestroy(() => { this.request?.unsubscribe(); this.classRequest?.unsubscribe(); this.feeRequest?.unsubscribe(); });
  }

  /** `reopen` : relit aussi les candidats affichés, dont les frais dépendent du type choisi. */
  protected load(reopen = false): void {
    this.fetch(this.api.sessions(this.scope()!), sessions => {
      this.sessions.set(sessions);
      const selected = this.selected();
      if (selected) {
        const current = sessions.find(item => item.id === selected.id) ?? null;
        this.selected.set(current);
        if (reopen && current) this.open(current);
      }
    });
  }

  protected open(session: ExamSession): void {
    this.selected.set(session);
    this.candidates.set([]);
    this.fetch(this.api.candidates(this.scope()!, session.id), items => this.candidates.set(items));
  }

  protected close(): void {
    this.request?.unsubscribe();
    this.selected.set(null);
    this.candidates.set([]);
    this.stopAdding();
    this.candidateForm.set(null);
    this.error.set(null);
  }

  protected typeLabel(session: ExamSession): string { return EXAM_TYPES.find(item => item.code === session.type)?.label ?? session.type; }
  protected resultLabel(candidate: ExamCandidate): string { return EXAM_RESULTS.find(item => item.code === candidate.result)!.label; }
  protected fees(candidate: ExamCandidate): string {
    if (!candidate.fees) return '';
    return candidate.fees.map(fee => fee.paid >= fee.billed ? 'Réglé' : `Reste ${(fee.billed - fee.paid).toLocaleString(INTL_LOCALE)} ${fee.currency}`).join(', ') || 'Non facturé';
  }

  /** Ce qui empêche de déposer le dossier : pièces et informations d'état civil. */
  protected missing(candidate: ExamCandidate): string[] {
    const { student } = candidate;
    return [
      ...(this.selected()?.documents ?? []).filter(item => !candidate.receivedDocumentIds.includes(item.id!)).map(item => item.label),
      ...(!student.dateOfBirth ? ['date de naissance'] : []), ...(!student.placeOfBirth ? ['lieu de naissance'] : []), ...(!student.gender ? ['sexe'] : [])
    ];
  }

  protected editSession(session?: ExamSession): void {
    this.formError.set(null);
    this.sessionForm.set(session ? { ...session, documents: session.documents.map(item => ({ ...item })) }
      : { id: null, type: 'BEPC', name: '', registrationDeadline: null, startsOn: null, feeTypeId: null, feeTypeName: null, documents: DEFAULT_DOCUMENTS.map(label => ({ id: null, label })) });
    this.loadFeeTypes();
  }

  private loadFeeTypes(): void {
    this.feeRequest?.unsubscribe();
    this.feeTypes.set([]);
    this.feeTypeError.set(false);
    if (!this.canChooseFee()) return;
    this.feeRequest = this.tuition.getTuitionFeeTypes(this.scope()!.establishmentId).subscribe({ next: types => this.feeTypes.set(types), error: () => this.feeTypeError.set(true) });
  }

  protected addDocument(form: SaveExamSessionRequest): void { form.documents.push({ id: null, label: '' }); }
  protected removeDocument(form: SaveExamSessionRequest, index: number): void { form.documents.splice(index, 1); }

  protected saveSession(): void {
    const form = this.sessionForm();
    if (!form) return;
    if (!form.name.trim() || form.documents.some(item => !item.label.trim())) { this.formError.set('Renseignez le nom de la session et de chaque pièce.'); return; }
    const request: SaveExamSessionRequest = { type: form.type, name: form.name.trim(), registrationDeadline: form.registrationDeadline || null, startsOn: form.startsOn || null, feeTypeId: form.feeTypeId || null, documents: form.documents };
    this.submit(this.api.save(this.scope()!, form.id, request), () => { this.sessionForm.set(null); this.toast.success('Session enregistrée.'); this.load(this.selected()?.id === form.id); });
  }

  protected removeSession(session: ExamSession): void {
    this.confirmation.confirm(`Supprimer la session « ${session.name} » ?`, () => this.submit(this.api.delete(this.scope()!, session.id), () => { this.close(); this.load(); }));
  }

  protected startAdding(): void {
    const scope = this.scope()!;
    this.formError.set(null);
    this.eligible.set(null);
    this.adding.set(true);
    this.classRequest?.unsubscribe();
    this.classRequest = this.years.getClasses(scope.establishmentId, scope.academicYearId).subscribe({
      next: classes => this.classes.set(classes.filter(item => item.enabled)), error: (error: unknown) => this.formError.set(message(error))
    });
  }

  protected stopAdding(): void { this.classRequest?.unsubscribe(); this.adding.set(false); this.eligible.set(null); this.chosen.set(new Set()); }

  protected chooseClass(classId: string): void {
    this.classRequest?.unsubscribe();
    this.eligible.set(null);
    this.chosen.set(new Set());
    if (!classId) return;
    this.classRequest = this.api.eligible(this.scope()!, this.selected()!.id, classId).subscribe({
      next: students => { this.eligible.set(students); this.chosen.set(new Set(students.map(item => item.id))); }, error: (error: unknown) => this.formError.set(message(error))
    });
  }

  protected toggle(id: string): void {
    this.chosen.update(current => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });
  }

  protected register(): void {
    if (!this.chosen().size) return;
    this.submit(this.api.register(this.scope()!, this.selected()!.id, [...this.chosen()]), candidates => {
      this.candidates.set(candidates); this.stopAdding(); this.toast.success('Candidats ajoutés.'); this.load();
    });
  }

  protected editCandidate(candidate: ExamCandidate): void {
    this.formError.set(null);
    this.candidateForm.set({ ...candidate, receivedDocumentIds: [...candidate.receivedDocumentIds], name: `${candidate.student.lastName} ${candidate.student.firstName}` });
  }

  protected toggleDocument(form: UpdateExamCandidateRequest, id: string): void {
    form.receivedDocumentIds = form.receivedDocumentIds.includes(id) ? form.receivedDocumentIds.filter(item => item !== id) : [...form.receivedDocumentIds, id];
  }

  protected saveCandidate(): void {
    const form = this.candidateForm();
    if (!form) return;
    const request: UpdateExamCandidateRequest = {
      receivedDocumentIds: form.receivedDocumentIds, candidateNumber: form.candidateNumber || null, center: form.center || null, series: form.series || null,
      submittedOn: form.submittedOn || null, result: form.result, mention: form.mention || null
    };
    this.submit(this.api.updateCandidate(this.scope()!, this.selected()!.id, form.id, request), saved => {
      this.candidates.update(items => items.map(item => item.id === saved.id ? saved : item));
      this.candidateForm.set(null);
      this.toast.success('Dossier enregistré.');
      this.load();
    });
  }

  protected removeCandidate(candidate: ExamCandidate): void {
    this.confirmation.confirm(`Retirer ${candidate.student.lastName} ${candidate.student.firstName} de cette session ?`, () =>
      this.submit(this.api.removeCandidate(this.scope()!, this.selected()!.id, candidate.id), () => {
        this.candidates.update(items => items.filter(item => item.id !== candidate.id));
        this.load();
      }));
  }

  protected export(session: ExamSession): void {
    this.submit(this.api.export(this.scope()!, session.id), file => this.downloads.save(file, `candidats-${session.name}.csv`));
  }

  private fetch<T>(request: Observable<T>, next: (value: T) => void): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.request = request.pipe(finalize(() => this.loading.set(false))).subscribe({ next, error: (error: unknown) => this.error.set(message(error)) });
  }

  private submit<T>(request: Observable<T>, next: (value: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.formError.set(null);
    this.error.set(null);
    request.pipe(finalize(() => this.busy.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next, error: (error: unknown) => (this.sessionForm() || this.candidateForm() || this.adding() ? this.formError : this.error).set(message(error))
    });
  }
}

function message(error: unknown): string { return REFUSALS[apiErrorCode(error) ?? ''] ?? apiError(error); }
