import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { Conversation, ConversationKind } from '../../../models/communication/conversation.model';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { ConversationBoardComponent } from '../conversation-board/conversation-board.component';
import { ConversationFormComponent } from '../conversation-form/conversation-form.component';

/** Messagerie de l'école : échanges avec les tuteurs et échanges internes. */
import { ToastService } from '../../../service/toast-service/toast.service';

@Component({
  selector: 'app-conversation-workspace',
  imports: [DialogComponent, ConversationBoardComponent, ConversationFormComponent],
  templateUrl: './conversation-workspace.component.html',
  styleUrl: './conversation-workspace.component.css'
})
export class ConversationWorkspaceComponent {
  private readonly access = inject(WorkspaceAccessService);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap);
  protected readonly establishmentId = computed(() => this.params()?.get('establishmentId') ?? '');
  protected readonly scope = computed(() => ({ establishmentId: this.establishmentId() }));
  protected readonly kind = signal<ConversationKind>('SCHOOL_GUARDIAN');
  protected readonly creating = signal(false);
  protected readonly busy = signal(false);
  protected readonly created = signal<Conversation | null>(null);
  private readonly toast = inject(ToastService);

  constructor() {
    effect(() => { this.establishmentId(); untracked(() => { this.creating.set(false); this.created.set(null); }); });
  }

  protected readonly member = computed(() => this.access.isMember(this.establishmentId()));

  protected can(action: 'create' | 'reply' | 'close'): boolean {
    return this.member() && this.access.hasPermission(`can_conversation_${action}`, this.establishmentId());
  }

  protected onCreated(conversation: Conversation): void {
    this.creating.set(false);
    this.kind.set(conversation.kind);
    this.created.set(conversation);
    this.toast.success('Le message a été envoyé.');
  }

  protected selectKind(kind: ConversationKind): void {
    this.created.set(null);
    this.kind.set(kind);
  }
}
