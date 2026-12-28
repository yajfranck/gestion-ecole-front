import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { Conversation, ConversationMessage, ConversationScope } from '../../../models/communication/conversation.model';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { ConversationService } from '../../../service/conversation-service/conversation.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { PaymentOperation } from '../../../shared/payment-operation';
import { apiError, clientMessageIdReused } from '../../../shared/api-error';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';
import { subscriptionError } from '../../../shared/subscription-error';

/** Fil d'une conversation, commun à l'école et au tuteur. */
@Component({
  selector: 'app-conversation-thread',
  imports: [DatePipe, FormsModule],
  templateUrl: './conversation-thread.component.html',
  styleUrl: './conversation-thread.component.css'
})
export class ConversationThreadComponent {
  private readonly api = inject(ConversationService);
  private readonly summary = inject(CommunicationSummaryService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);
  readonly scope = input.required<ConversationScope>();
  readonly conversation = input.required<Conversation>();
  readonly canReply = input(false);
  readonly canClose = input(false);
  readonly back = output<void>();
  /** Conversation lue, complétée ou close : la liste doit être actualisée. */
  readonly changed = output<Conversation>();

  private readonly conversationId = computed(() => this.conversation().id);
  /** Du plus récent au plus ancien, comme le serveur ; l'affichage inverse l'ordre. */
  private readonly messages = signal<ConversationMessage[]>([]);
  protected readonly ordered = computed(() => [...this.messages()].reverse());
  protected readonly hasOlder = signal(false);
  protected readonly loading = signal(false);
  protected readonly loadingOlder = signal(false);
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly toast = inject(ToastService);
  private readonly operation = new PaymentOperation();
  protected draft = '';
  private olderPage = 0;
  private request: Subscription | null = null;

  constructor() {
    effect(() => {
      this.conversationId();
      untracked(() => { this.draft = ''; this.messages.set([]); this.load(); });
    });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.loadingOlder.set(false);
    this.error.set(null);
    this.request = this.api.messages(this.scope(), this.conversationId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        // Lors d'une actualisation, le compteur de la liste peut dater d'avant les nouveaux messages.
        const known = this.messages();
        const received = known.length > 0 && page.content.some(item => !item.mine && !known.some(message => message.id === item.id));
        this.messages.set(page.content);
        this.hasOlder.set(!page.last);
        this.olderPage = 0;
        this.loading.set(false);
        if (received || this.conversation().unreadCount) this.markRead(page.content[0]);
      },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected loadOlder(): void {
    if (this.loading() || this.loadingOlder()) return;
    this.loadingOlder.set(true);
    this.request = this.api.messages(this.scope(), this.conversationId(), this.olderPage + 1).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.olderPage = page.page;
        // Un message arrivé entre deux lectures décale les pages : ne pas le répéter.
        this.messages.update(current => [...current, ...page.content.filter(item => !current.some(message => message.id === item.id))]);
        this.hasOlder.set(!page.last);
        this.loadingOlder.set(false);
      },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loadingOlder.set(false); }
    });
  }

  protected send(): void {
    const body = this.draft.trim();
    const conversation = this.conversation();
    if (!body || this.sending() || !this.canReply() || conversation.closed) return;
    this.sending.set(true);
    this.error.set(null);
    this.api.reply(this.scope(), conversation.id, body, this.operation.forRequest({ conversation: conversation.id, body })).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: message => {
        this.sending.set(false);
        this.operation.complete();
        const current = conversation.id === this.conversationId();
        if (current) {
          this.draft = '';
          // Un renvoi peut rendre un message déjà enregistré, voire déjà affiché après une actualisation.
          this.messages.update(items => [message, ...items.filter(item => item.id !== message.id)].sort((a, b) => b.sentAt.localeCompare(a.sentAt)));
        }
        this.changed.emit({ ...conversation, ...this.latest(current ? this.messages()[0] : message), unreadCount: 0 });
      },
      error: (error: unknown) => {
        this.sending.set(false);
        if (error instanceof HttpErrorResponse && error.error?.code === 'CONVERSATION_GUARDIAN_UNREACHABLE') { this.error.set('Ce tuteur n’a plus accès à cet élève : votre réponse n’a pas été envoyée.'); return; }
        if (clientMessageIdReused(error)) { this.operation.complete(); this.error.set(apiError(error)); return; }
        const closed = !subscriptionError(error) && error instanceof HttpErrorResponse && error.status === 409;
        this.error.set(closed ? 'Cette conversation est close : votre réponse n’a pas été envoyée.' : apiError(error));
        if (closed) this.changed.emit({ ...conversation, closed: true });
      }
    });
  }

  protected close(): void {
    const conversation = this.conversation();
    const scope = this.scope();
    if (!this.canClose() || conversation.closed || this.sending() || !('establishmentId' in scope)) return;
    this.confirmation.confirm(`Clore la conversation « ${conversation.subject} » ? Plus personne ne pourra y répondre.`, () => {
      this.sending.set(true);
      this.api.close(scope.establishmentId, conversation.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.sending.set(false); this.toast.success('La conversation est close.'); this.changed.emit({ ...conversation, closed: true }); },
        error: (error: unknown) => { this.sending.set(false); this.toast.error(apiError(error)); }
      });
    }, 'Clore la conversation');
  }

  private markRead(latest?: ConversationMessage): void {
    const conversation = { ...this.conversation(), ...(latest ? this.latest(latest) : {}) };
    this.api.markRead(this.scope(), conversation.id).subscribe({
      next: () => { this.summary.refresh(); this.changed.emit({ ...conversation, unreadCount: 0 }); },
      error: () => undefined
    });
  }

  private latest(message: ConversationMessage): Pick<Conversation, 'lastMessageAt' | 'lastMessagePreview'> {
    return { lastMessageAt: message.sentAt, lastMessagePreview: message.body.slice(0, 120) };
  }
}
