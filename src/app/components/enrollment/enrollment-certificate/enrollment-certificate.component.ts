import { INTL_LOCALE } from '../../../i18n/language';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { CERTIFICATE_CONFLICT_MESSAGES, CertificateAvailability, CertificateDeliveryStatus, EnrollmentCertificateDeliveries } from '../../../models/enrollment-certificate/enrollment-certificate.model';
import { Guardian } from '../../../models/guardian/guardian.model';
import { EnrollmentCertificateService } from '../../../service/enrollment-certificate-service/enrollment-certificate.service';
import { FileDownloadService } from '../../../service/file-download-service/file-download.service';
import { GuardianService } from '../../../service/guardian-service/guardian.service';
import { apiError } from '../../../shared/api-error';
import { subscriptionError } from '../../../shared/subscription-error';

const MAX_RECIPIENTS = 20;

/**
 * Téléchargement et envoi aux tuteurs du certificat de scolarité d'un élève inscrit. Les actions ne sont
 * proposées que si le serveur accepte de le délivrer : inscription active et frais exigés soldés.
 */
@Component({
  selector: 'app-enrollment-certificate',
  templateUrl: './enrollment-certificate.component.html',
  styleUrl: './enrollment-certificate.component.css'
})
export class EnrollmentCertificateComponent {
  private readonly access = inject(WorkspaceAccessService);
  private readonly api = inject(EnrollmentCertificateService);
  private readonly guardianApi = inject(GuardianService);
  private readonly files = inject(FileDownloadService);
  private readonly destroyRef = inject(DestroyRef);
  readonly establishmentId = input.required<string>();
  readonly academicYearId = input.required<string>();
  readonly academicYearName = input('');
  readonly studentId = input.required<string>();
  readonly studentNumber = input('');
  protected readonly canDownload = computed(() => this.access.hasPermission('can_enrollment_certificate_read', this.establishmentId()));
  protected readonly canSend = computed(() => this.access.hasPermission('can_enrollment_certificate_send', this.establishmentId()));
  protected readonly canChoose = computed(() => this.access.hasPermission('can_guardian_read', this.establishmentId()));
  protected readonly availability = signal<CertificateAvailability | null>(null);
  protected readonly availabilityError = signal<string | null>(null);
  protected readonly available = computed(() => !!this.availability()?.available);
  protected readonly unavailableMessage = computed(() => {
    const current = this.availability();
    if (!current || current.available) return null;
    if (current.reason !== 'REQUIRED_FEES_UNPAID') return CERTIFICATE_CONFLICT_MESSAGES[current.reason ?? 'ENROLLMENT_NOT_ACTIVE'];
    const types = new Intl.ListFormat(INTL_LOCALE, { type: 'conjunction' }).format(current.unpaidFeeTypes.map(name => `« ${name} »`));
    return `Certificat indisponible : l’élève doit d’abord régler entièrement ${types}.`;
  });
  private availabilityRequest?: Subscription;
  protected readonly busy = signal<'download' | 'send' | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly sending = signal(false);
  protected readonly guardians = signal<Guardian[] | null>(null);
  protected readonly guardiansError = signal<string | null>(null);
  protected readonly recipients = signal<ReadonlySet<string>>(new Set());
  protected readonly deliveries = signal<EnrollmentCertificateDeliveries['deliveries'] | null>(null);
  protected readonly ready = computed(() => !this.canChoose() || (!!this.guardians() && this.recipients().size > 0 && this.recipients().size <= MAX_RECIPIENTS));
  protected readonly statusLabels: Readonly<Record<CertificateDeliveryStatus, string>> = {
    SENT: 'Certificat envoyé', FAILED: 'Envoi refusé par le service de messagerie', NO_EMAIL: 'Aucune adresse e-mail'
  };

  constructor() {
    effect(() => {
      this.establishmentId(); this.academicYearId(); this.studentId();
      const allowed = this.canDownload() || this.canSend();
      untracked(() => {
        this.sending.set(false); this.error.set(null); this.deliveries.set(null); this.guardians.set(null);
        if (allowed) this.loadAvailability(); else this.availabilityRequest?.unsubscribe();
      });
    });
  }

  protected loadAvailability(): void {
    this.availabilityRequest?.unsubscribe();
    this.availability.set(null);
    this.availabilityError.set(null);
    this.availabilityRequest = this.api.getAvailability(this.establishmentId(), this.academicYearId(), this.studentId())
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: availability => this.availability.set(availability),
        error: (error: unknown) => this.availabilityError.set(this.message(error))
      });
  }

  protected download(): void {
    if (this.busy() || !this.canDownload() || !this.available()) return;
    this.busy.set('download');
    this.error.set(null);
    const name = ['certificat-scolarite', this.studentNumber(), this.academicYearName()].filter(Boolean).join('-').replace(/[^\p{L}\p{N}-]+/gu, '-');
    this.api.download(this.establishmentId(), this.academicYearId(), this.studentId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => { this.busy.set(null); this.files.save(blob, `${name}.pdf`); },
      error: (error: unknown) => { this.busy.set(null); this.refused(error); }
    });
  }

  protected prepare(): void {
    if (this.busy() || !this.canSend() || !this.available()) return;
    this.sending.set(true);
    this.error.set(null);
    this.deliveries.set(null);
    if (this.canChoose() && !this.guardians()) this.loadGuardians();
  }

  protected loadGuardians(): void {
    this.guardiansError.set(null);
    this.guardianApi.getGuardians(this.establishmentId(), this.studentId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: guardians => {
        this.guardians.set(guardians);
        this.recipients.set(new Set(guardians.filter(guardian => guardian.email).slice(0, MAX_RECIPIENTS).map(guardian => guardian.id)));
      },
      error: (error: unknown) => this.guardiansError.set(apiError(error))
    });
  }

  protected toggle(id: string, checked: boolean): void {
    this.recipients.update(current => {
      const next = new Set(current);
      if (checked) next.add(id); else next.delete(id);
      return next;
    });
  }

  protected send(): void {
    if (this.busy() || !this.canSend() || !this.available() || !this.ready()) return;
    this.busy.set('send');
    this.error.set(null);
    this.api.send(this.establishmentId(), this.academicYearId(), this.studentId(), [...this.recipients()]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.busy.set(null); this.sending.set(false); this.deliveries.set(result.deliveries); },
      error: (error: unknown) => { this.busy.set(null); this.refused(error); }
    });
  }

  protected guardianName(id: string): string {
    const guardian = this.guardians()?.find(item => item.id === id);
    return guardian ? `${guardian.firstName} ${guardian.lastName}` : 'Tuteur';
  }

  /** Une annulation ou un remboursement a pu retirer le certificat entre-temps : le motif est relu sur le serveur. */
  private refused(error: unknown): void {
    if (error instanceof HttpErrorResponse && error.status === 409 && error.error?.code !== 'GUARDIAN_EMAIL_MISSING') {
      this.sending.set(false);
      this.loadAvailability();
      return;
    }
    this.error.set(this.message(error));
  }

  private message(error: unknown): string {
    const subscription = subscriptionError(error);
    if (subscription) return subscription;
    if (error instanceof HttpErrorResponse) {
      if (error.status === 409) return CERTIFICATE_CONFLICT_MESSAGES[error.error?.code] ?? apiError(error);
      if (error.status === 404) return 'Cet élève n’est pas inscrit pour l’année scolaire affichée.';
      if (error.status === 502) return 'Le service de messagerie n’a pas accepté le certificat. Réessayez plus tard ou téléchargez-le.';
      if (error.status === 500) return 'Le certificat n’a pas pu être généré. Réessayez.';
    }
    return apiError(error);
  }
}
