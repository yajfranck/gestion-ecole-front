import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { LICENSE_FEATURE_LABELS, LicenseFeature, LicenseOffer } from '../../../models/license/license.model';
import { LicenseService } from '../../../service/license-service/license.service';
import { apiError } from '../../../shared/api-error';

/** Création d'une offre de licence du catalogue de la plateforme. */
@Component({
  selector: 'app-license-offer-form',
  imports: [FormsModule],
  templateUrl: './license-offer-form.component.html',
  styleUrl: './license-offer-form.component.css'
})
export class LicenseOfferFormComponent {
  private readonly access = inject(WorkspaceAccessService);
  private readonly api = inject(LicenseService);
  private readonly destroyRef = inject(DestroyRef);
  readonly created = output<LicenseOffer>();
  readonly cancelled = output<void>();
  readonly busyChange = output<boolean>();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly features = signal<ReadonlySet<LicenseFeature>>(new Set());
  protected readonly choices = Object.entries(LICENSE_FEATURE_LABELS) as [LicenseFeature, string][];
  protected name = '';
  protected code = '';

  protected toggle(feature: LicenseFeature, checked: boolean): void {
    this.features.update(current => {
      const next = new Set(current);
      if (checked) next.add(feature); else next.delete(feature);
      return next;
    });
  }

  protected save(): void {
    const code = this.code.trim();
    const name = this.name.trim();
    if (this.saving() || !this.access.hasPlatformPermission('can_license_offer_create')) return;
    if (!code || !name || code.length > 40 || name.length > 100 || !this.features().size) {
      this.error.set('Renseignez un nom, un code et au moins une fonctionnalité.'); return;
    }
    this.saving.set(true); this.busyChange.emit(true); this.error.set(null);
    this.api.createOffer({ code, name, features: [...this.features()] }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: offer => { this.saving.set(false); this.busyChange.emit(false); this.created.emit(offer); },
      error: (error: unknown) => {
        this.saving.set(false); this.busyChange.emit(false);
        this.error.set(error instanceof HttpErrorResponse && error.status === 409 ? 'Une offre utilise déjà ce code. Choisissez-en un autre.' : apiError(error));
      }
    });
  }
}
