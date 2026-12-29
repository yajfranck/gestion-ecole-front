import { INTL_LOCALE } from '../../../i18n/language';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { AUDIT_OUTCOME_LABELS, AuditEventPage, AuditOutcome, AuditQuery } from '../../../models/audit/audit-event.model';
import type { Establishment } from '../../../models/establishment/establishment.model';
import { AuditService } from '../../../service/audit-service/audit.service';
import { EstablishmentService } from '../../../service/establishment-service/establishment.service';
import { apiError } from '../../../shared/api-error';
import { PaginationComponent } from '../../../shared/pagination/pagination.component';
import { AUDIT_ACTION_OPTIONS, auditActionLabel } from './audit-action-label';

type Filters = Required<Pick<AuditQuery, 'from' | 'to' | 'actor' | 'action' | 'outcome' | 'establishmentId'>>;
const noFilters = (): Filters => ({ from: '', to: '', actor: '', action: '', outcome: '', establishmentId: '' });
const TONES: Readonly<Record<AuditOutcome, string>> = {
  SUCCESS: 'border-success-line bg-success-soft text-success',
  DENIED: 'border-warning-line bg-warning-soft text-warning',
  FAILED: 'border-danger-line bg-danger-soft text-danger'
};

/** Journal des opérations, en lecture seule : celui d'un établissement, ou de toute la plateforme (`data.global`). */
@Component({
  selector: 'app-audit-log',
  imports: [FormsModule, PaginationComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './audit-log.component.html',
  styleUrl: './audit-log.component.css'
})
export class AuditLogComponent {
  private readonly api = inject(AuditService);
  private readonly establishmentApi = inject(EstablishmentService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  protected readonly global = this.route.snapshot.data['global'] === true;
  private readonly params = toSignal(this.route.paramMap);
  private readonly establishmentId = computed(() => this.global ? '' : this.params()?.get('establishmentId') ?? '');
  protected readonly allowed = computed(() => this.global
    ? this.access.hasPlatformPermission('can_platform_audit_event_read') : this.access.hasPermission('can_audit_event_read', this.establishmentId()));
  protected readonly establishments = signal<Establishment[]>([]);
  protected readonly result = signal<AuditEventPage | null>(null);
  protected readonly timeZone = computed(() => this.result()?.timeZone);
  /** Le `DatePipe` n'accepte pas de fuseau nommé. */
  private readonly dateFormat = computed(() => new Intl.DateTimeFormat(INTL_LOCALE, {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: this.timeZone()
  }));
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly dateError = signal<string | null>(null);
  protected readonly actions = AUDIT_ACTION_OPTIONS.filter(option => this.global || !option.platformOnly);
  protected readonly outcomes = Object.entries(AUDIT_OUTCOME_LABELS) as [AuditOutcome, string][];
  /** Saisie du formulaire ; `applied` porte les filtres de la page affichée. */
  protected draft = noFilters();
  protected readonly applied = signal(noFilters());
  protected readonly filtered = computed(() => Object.values(this.applied()).some(Boolean));
  private request?: Subscription;
  private requestedPage = 0;

  constructor() {
    if (this.global && this.access.has('can_establishment_read')) {
      this.establishmentApi.getAccessible().pipe(takeUntilDestroyed()).subscribe({
        next: items => this.establishments.set([...items].sort((a, b) => a.name.localeCompare(b.name, 'fr'))), error: () => undefined
      });
    }
    effect(() => {
      this.establishmentId();
      untracked(() => { this.result.set(null); this.draft = noFilters(); this.applied.set(noFilters()); this.dateError.set(null); this.load(); });
    });
  }

  protected load(page = 0): void {
    this.request?.unsubscribe();
    this.error.set(null);
    this.requestedPage = page;
    if (!this.allowed()) return;
    this.loading.set(true);
    const { establishmentId, ...filters } = this.applied();
    const call = this.global ? this.api.forPlatform({ ...filters, establishmentId, page }) : this.api.forEstablishment(this.establishmentId(), { ...filters, page });
    this.request = call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.result.set(result); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected reload(): void { this.load(this.requestedPage); }

  protected apply(): void {
    if (this.draft.from && this.draft.to && this.draft.from > this.draft.to) { this.dateError.set('La date de début doit précéder la date de fin.'); return; }
    this.dateError.set(null);
    this.applied.set({ ...this.draft, actor: this.draft.actor.trim() });
    this.load();
  }

  protected clear(): void { this.draft = noFilters(); this.dateError.set(null); this.applied.set(noFilters()); this.load(); }

  protected date(instant: string): string { return this.dateFormat().format(new Date(instant)); }
  protected label(action: string): string { return auditActionLabel(action); }
  protected outcomeLabel(outcome: AuditOutcome): string { return AUDIT_OUTCOME_LABELS[outcome] ?? outcome; }
  protected tone(outcome: AuditOutcome): string { return TONES[outcome] ?? TONES.FAILED; }
}
