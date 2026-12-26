import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Conversation, ConversationScope } from '../../../models/communication/conversation.model';
import { GuardianChild } from '../../../models/guardian/guardian.model';
import { GuardianService } from '../../../service/guardian-service/guardian.service';
import { apiError } from '../../../shared/api-error';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { ConversationBoardComponent } from '../conversation-board/conversation-board.component';
import { GuardianConversationFormComponent } from '../guardian-conversation-form/guardian-conversation-form.component';

/** Messagerie du tuteur avec les écoles de ses enfants. */
import { ToastService } from '../../../service/toast-service/toast.service';

@Component({
  selector: 'app-guardian-conversations',
  imports: [DialogComponent, ConversationBoardComponent, GuardianConversationFormComponent],
  templateUrl: './guardian-conversations.component.html',
  styleUrl: './guardian-conversations.component.css'
})
export class GuardianConversationsComponent {
  private readonly guardians = inject(GuardianService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly scope: ConversationScope = { guardian: true };
  protected readonly children = signal<GuardianChild[] | null>(null);
  protected readonly childrenError = signal<string | null>(null);
  protected readonly creating = signal(false);
  protected readonly busy = signal(false);
  protected readonly created = signal<Conversation | null>(null);
  private readonly toast = inject(ToastService);

  constructor() { this.loadChildren(); }

  protected loadChildren(): void {
    this.childrenError.set(null);
    this.guardians.getMyChildren().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: children => this.children.set(children),
      error: (error: unknown) => this.childrenError.set(apiError(error))
    });
  }

  protected onCreated(conversation: Conversation): void {
    this.creating.set(false);
    this.created.set(conversation);
    this.toast.success('Le message a été envoyé.');
  }
}
