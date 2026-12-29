import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { DocumentVerification } from '../../../models/document-verification/document-verification.model';
import { DocumentVerificationService } from '../../../service/document-verification-service/document-verification.service';
import { apiError } from '../../../shared/api-error';
import { AppLogoComponent } from '../../../shared/app-logo/app-logo.component';
import { formatMoney } from '../../../shared/tuition';

const LABELS: Record<DocumentVerification['type'], { valid: string; cancelled: string; subject: string; date: string }> = {
  PAYMENT_RECEIPT: { valid: 'Reçu authentique.', cancelled: 'Paiement annulé ou remboursé : ce reçu n’est plus valable.', subject: 'Frais', date: 'Paiement enregistré le' },
  ENROLLMENT_CERTIFICATE: { valid: 'Certificat authentique.', cancelled: 'Inscription annulée : ce certificat n’est plus valable.', subject: 'Classe', date: 'Inscription enregistrée le' },
  REPORT_CARD: { valid: 'Bulletin authentique.', cancelled: 'Bulletin retiré par l’école : il n’est pas valable actuellement.', subject: 'Résultat', date: 'Publié le' }
};

/** Page publique ouverte par le QR code d'un document imprimé. */
@Component({
  selector: 'app-document-verification',
  imports: [AppLogoComponent, DatePipe],
  templateUrl: './document-verification.component.html'
})
export class DocumentVerificationComponent {
  private readonly api = inject(DocumentVerificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly code = inject(ActivatedRoute).snapshot.paramMap.get('code') ?? '';
  protected readonly formatMoney = formatMoney;
  protected readonly loading = signal(true);
  protected readonly unknown = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly result = signal<DocumentVerification | null>(null);
  protected readonly receipt = computed(() => this.result()?.type === 'PAYMENT_RECEIPT');

  protected readonly labels = computed(() => LABELS[this.result()?.type ?? 'PAYMENT_RECEIPT']);

  constructor() { this.load(); }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.verify(this.code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.result.set(result); this.loading.set(false); },
      error: (error: unknown) => {
        this.loading.set(false);
        if (error instanceof HttpErrorResponse && error.status === 404) this.unknown.set(true);
        else this.error.set(apiError(error));
      }
    });
  }
}
