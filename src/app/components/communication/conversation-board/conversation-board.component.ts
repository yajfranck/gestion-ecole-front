import { DatePipe } from '@angular/common';
import { Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { Conversation, ConversationKind, ConversationScope } from '../../../models/communication/conversation.model';
import { Page } from '../../../models/page/page.model';
import { ConversationService } from '../../../service/conversation-service/conversation.service';
import { apiError } from '../../../shared/api-error';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { ConversationThreadComponent } from '../conversation-thread/conversation-thread.component';

/** Liste des conversations et fil ouvert ; sur mobile, le fil remplace la liste. */
@Component({
  selector: 'app-conversation-board',
  imports: [DatePipe, PaginationComponent, ConversationThreadComponent],
  templateUrl: './conversation-board.component.html',
  styleUrl: './conversation-board.component.css'
})
export class ConversationBoardComponent {
  private readonly api = inject(ConversationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly scope = input.required<ConversationScope>();
  readonly kind = input<ConversationKind | null>(null);
  /** Conversation à afficher d'emblée, par exemple celle qui vient d'être créée. */
  readonly opened = input<Conversation | null>(null);
  readonly canReply = input(false);
  readonly canClose = input(false);
  protected readonly page = signal<Page<Conversation> | null>(null);
  protected readonly selected = signal<Conversation | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  private request: Subscription | null = null;

  constructor() {
    effect(() => {
      this.scope();
      this.kind();
      const opened = this.opened();
      untracked(() => { this.selected.set(opened); this.page.set(null); this.load(); });
    });
  }

  protected load(page = 0): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    this.request = this.api.list(this.scope(), this.kind(), page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.page.set(result); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected onChanged(conversation: Conversation): void {
    if (this.selected()?.id === conversation.id) this.selected.set(conversation);
    this.page.update(page => page && { ...page, content: page.content.map(item => item.id === conversation.id ? conversation : item) });
  }

  protected correspondents(item: Conversation): string {
    if (item.kind === 'INTERNAL') return item.participantNames.join(', ');
    return 'guardian' in this.scope() ? `${item.establishmentName} · ${item.studentName}` : `${item.guardianName} · ${item.studentName}`;
  }
}
