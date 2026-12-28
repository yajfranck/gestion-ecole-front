import { Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, debounceTime, map, of, Subject, switchMap, tap } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { Conversation, CreateConversationRequest, ConversationKind, ConversationRecipients, EmployeeRecipient, GuardianRecipient } from '../../../models/communication/conversation.model';
import { ConversationService } from '../../../service/conversation-service/conversation.service';
import { PaymentOperation } from '../../../shared/payment-operation';
import { apiError, clientMessageIdReused } from '../../../shared/api-error';

const MIN_LENGTH = 2;

/** Nouvelle conversation ouverte par l'école, avec un tuteur ou entre collègues. */
@Component({
  selector: 'app-conversation-form',
  imports: [FormsModule],
  templateUrl: './conversation-form.component.html',
  styleUrl: './conversation-form.component.css'
})
export class ConversationFormComponent {
  private readonly api = inject(ConversationService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly initialKind = input<ConversationKind>('SCHOOL_GUARDIAN');
  readonly created = output<Conversation>();
  readonly cancelled = output<void>();
  readonly busyChange = output<boolean>();

  protected readonly kind = signal<ConversationKind>('SCHOOL_GUARDIAN');
  protected readonly search = signal('');
  protected readonly results = signal<ConversationRecipients | null>(null);
  protected readonly searching = signal(false);
  protected readonly searchError = signal<string | null>(null);
  protected readonly guardian = signal<GuardianRecipient | null>(null);
  protected readonly employees = signal<readonly EmployeeRecipient[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected subject = '';
  protected body = '';
  private readonly operation = new PaymentOperation();
  private readonly searches = new Subject<string>();

  constructor() {
    effect(() => this.kind.set(this.initialKind()));
    this.searches.pipe(
      map(value => value.trim()),
      tap(value => { this.results.set(null); this.searchError.set(null); this.searching.set(value.length >= MIN_LENGTH); }),
      debounceTime(300),
      switchMap(value => value.length < MIN_LENGTH ? of(null) : this.api.recipients(this.establishmentId(), value).pipe(
        catchError((error: unknown) => { this.searchError.set(apiError(error)); return of(null); }))),
      takeUntilDestroyed()
    ).subscribe(results => { this.results.set(results); this.searching.set(false); });
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.searches.next(value);
  }

  protected selectKind(kind: ConversationKind): void { this.kind.set(kind); }

  protected chooseGuardian(item: GuardianRecipient): void {
    this.guardian.set(item);
    this.onSearch('');
  }

  protected addEmployee(item: EmployeeRecipient): void {
    if (!this.hasEmployee(item.id)) this.employees.update(items => [...items, item]);
    this.onSearch('');
  }

  protected removeEmployee(id: string): void { this.employees.update(items => items.filter(item => item.id !== id)); }
  protected hasEmployee(id: string): boolean { return this.employees().some(item => item.id === id); }

  protected save(): void {
    if (this.saving() || !this.access.hasPermission('can_conversation_create', this.establishmentId())) return;
    const subject = this.subject.trim();
    const body = this.body.trim();
    const guardian = this.guardian();
    const toGuardian = this.kind() === 'SCHOOL_GUARDIAN';
    if (toGuardian ? !guardian : !this.employees().length) { this.error.set('Choisissez un destinataire.'); return; }
    if (!subject || !body) { this.error.set('Renseignez un objet et un message.'); return; }
    this.setSaving(true);
    this.error.set(null);
    const request: CreateConversationRequest = {
      kind: this.kind(), subject, body,
      ...(toGuardian && guardian ? { studentId: guardian.studentId, guardianId: guardian.guardianId } : { employeeIds: this.employees().map(item => item.id) })
    };
    this.api.create(this.establishmentId(), { ...request, clientMessageId: this.operation.forRequest(request) }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: conversation => { this.operation.complete(); this.setSaving(false); this.created.emit(conversation); },
      error: (error: unknown) => { this.setSaving(false); if (clientMessageIdReused(error)) this.operation.complete(); this.error.set(apiError(error)); }
    });
  }

  private setSaving(value: boolean): void {
    this.saving.set(value);
    this.busyChange.emit(value);
  }
}
