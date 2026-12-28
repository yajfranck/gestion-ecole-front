import { Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Conversation } from '../../../models/communication/conversation.model';
import { GuardianChild } from '../../../models/guardian/guardian.model';
import { ConversationService } from '../../../service/conversation-service/conversation.service';
import { PaymentOperation } from '../../../shared/payment-operation';
import { apiError, clientMessageIdReused } from '../../../shared/api-error';

/** Message d'un tuteur à l'école, à propos d'un de ses enfants. */
@Component({
  selector: 'app-guardian-conversation-form',
  imports: [FormsModule],
  templateUrl: './guardian-conversation-form.component.html',
  styleUrl: './guardian-conversation-form.component.css'
})
export class GuardianConversationFormComponent {
  private readonly api = inject(ConversationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly children = input.required<readonly GuardianChild[]>();
  readonly created = output<Conversation>();
  readonly cancelled = output<void>();
  readonly busyChange = output<boolean>();
  protected readonly childId = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly operation = new PaymentOperation();
  protected subject = '';
  protected body = '';

  constructor() {
    effect(() => { if (this.children().length === 1) this.childId.set(this.children()[0].id); });
  }

  protected save(): void {
    if (this.saving()) return;
    const child = this.children().find(item => item.id === this.childId());
    const subject = this.subject.trim();
    const body = this.body.trim();
    if (!child) { this.error.set('Choisissez l’enfant concerné.'); return; }
    if (!subject || !body) { this.error.set('Renseignez un objet et un message.'); return; }
    this.setSaving(true);
    this.error.set(null);
    const request = { establishmentId: child.establishmentId, studentId: child.id, subject, body };
    this.api.createAsGuardian({ ...request, clientMessageId: this.operation.forRequest(request) }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: conversation => { this.operation.complete(); this.setSaving(false); this.created.emit(conversation); },
      error: (error: unknown) => { this.setSaving(false); if (clientMessageIdReused(error)) this.operation.complete(); this.error.set(apiError(error)); }
    });
  }

  private setSaving(value: boolean): void {
    this.saving.set(value);
    this.busyChange.emit(value);
  }
}
