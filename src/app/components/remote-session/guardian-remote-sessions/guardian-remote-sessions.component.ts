import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { GuardianChild } from '../../../models/guardian/guardian.model';
import { Page } from '../../../models/page/page.model';
import { GuardianRemoteSession, PARTICIPATION_LABELS, REMOTE_SESSION_PHASE_LABELS, remoteSessionJoinUrl, remoteSessionPeriod, remoteSessionTone } from '../../../models/remote-session/remote-session.model';
import { GuardianService } from '../../../service/guardian-service/guardian.service';
import { RemoteSessionService } from '../../../service/remote-session-service/remote-session.service';
import { apiError } from '../../../shared/api-error';
import { secureExternalUrl } from '../../../shared/external-link';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';

/** Séances à distance de la classe d'un enfant, vues par son tuteur. */
@Component({
  selector: 'app-guardian-remote-sessions',
  imports: [DatePipe, RouterLink, PaginationComponent],
  templateUrl: './guardian-remote-sessions.component.html',
  styleUrl: './guardian-remote-sessions.component.css'
})
export class GuardianRemoteSessionsComponent {
  private readonly api = inject(RemoteSessionService);
  private readonly guardians = inject(GuardianService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap);
  protected readonly studentId = computed(() => this.params()?.get('studentId') ?? '');
  protected readonly yearId = computed(() => this.params()?.get('academicYearId') ?? '');
  protected readonly child = signal<GuardianChild | null>(null);
  protected readonly page = signal<Page<GuardianRemoteSession> | null>(null);
  protected readonly past = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly phases = REMOTE_SESSION_PHASE_LABELS;
  protected readonly participation = PARTICIPATION_LABELS;
  protected readonly secureUrl = secureExternalUrl;
  protected readonly joinUrl = remoteSessionJoinUrl;
  protected readonly tone = remoteSessionTone;
  private request: Subscription | null = null;

  constructor() {
    effect(() => {
      this.studentId();
      this.yearId();
      untracked(() => { this.child.set(null); this.past.set(false); this.page.set(null); this.load(); });
    });
  }

  protected select(past: boolean): void {
    if (this.past() === past) return;
    this.past.set(past);
    this.page.set(null);
    this.load();
  }

  protected load(page = 0): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set(null);
    const child = this.child();
    if (child) { this.loadSessions(child, page); return; }
    // L'établissement vient du lien tuteur, jamais de l'adresse.
    this.request = this.guardians.getMyChildren().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: children => {
        const found = children.find(item => item.id === this.studentId());
        if (!found) { this.error.set('Cet enfant n’est pas accessible depuis votre compte.'); this.loading.set(false); return; }
        this.child.set(found);
        this.loadSessions(found, page);
      },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  private loadSessions(child: GuardianChild, page: number): void {
    this.request = this.api.listForChild({ establishmentId: child.establishmentId, academicYearId: this.yearId() }, child.id, remoteSessionPeriod(this.past()), page).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.page.set(result); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }
}
