import { Component, computed, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { CommunicationSummaryService } from '../../../service/communication-summary-service/communication-summary.service';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';

/** École dont le compte lit la messagerie : celle qui est ouverte, sinon la première autorisée. */
export function schoolInbox(access: WorkspaceAccessService, current?: string): string | undefined {
  return [current, ...Object.keys(access.establishmentPermissions() ?? {})]
    .find(id => !!id && access.hasPermission('can_conversation_read', id));
}

/** Raccourcis de l'en-tête vers les annonces et messages, avec le nombre de non lus. */
@Component({
  selector: 'app-communication-indicator',
  imports: [RouterLink],
  templateUrl: './communication-indicator.component.html',
  styleUrl: './communication-indicator.component.css'
})
export class CommunicationIndicatorComponent {
  protected readonly communication = inject(CommunicationSummaryService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly context = inject(WorkspaceContextService);

  protected readonly announcements = computed(() => this.communication.summary()?.unreadAnnouncements ?? 0);
  protected readonly messages = computed(() => this.communication.summary()?.unreadMessages ?? 0);

  /** Boîte de l'école ouverte, sinon d'une école autorisée, sinon espace parent. */
  protected readonly messagesLink = computed<string[] | null>(() => {
    const school = schoolInbox(this.access, this.context.current()?.establishmentId);
    if (school) return ['/establishments', school, 'conversations'];
    return this.access.has('can_guardian_read_children') ? ['/parent/messages'] : null;
  });

  constructor() {
    effect(() => { if (this.communication.allowed()) untracked(() => this.communication.refreshOnNavigation()); });
    inject(Router).events.pipe(takeUntilDestroyed()).subscribe(event => {
      if (event instanceof NavigationEnd) this.communication.refreshOnNavigation();
    });
  }

  protected badge(count: number): string { return count > 99 ? '99+' : String(count); }

  protected label(name: string, count: number): string {
    return count ? `${name} : ${count} non lu${name === 'Annonces' ? 'e' : ''}${count > 1 ? 's' : ''}` : name;
  }
}
