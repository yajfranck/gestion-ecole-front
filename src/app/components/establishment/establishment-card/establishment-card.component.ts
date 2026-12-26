import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { Establishment } from '../../../models/establishment/establishment.model';
import { LicenseSummary, LicenseSummaryStatus } from '../../../models/license/license-summary';
import { PermissionDirective } from '../../../shared/permission/permission.directive';
import { formatEstablishmentTypes } from '../../../shared/establishment-type';

interface StatusView { label: string; classes: string; }

const STATUS_VIEWS: Record<LicenseSummaryStatus | 'UNKNOWN', StatusView> = {
  ACTIVE: { label: 'Licence active', classes: 'bg-success-soft text-success border-success-line' },
  UPCOMING: { label: 'Licence à venir', classes: 'bg-info-soft text-info border-info-line' },
  EXPIRED: { label: 'Licence expirée', classes: 'bg-danger-soft text-danger border-danger-line' },
  SUSPENDED: { label: 'Licence suspendue', classes: 'bg-warning-soft text-warning border-warning-line' },
  NONE: { label: 'Licence non enregistrée', classes: 'bg-warning-soft text-warning border-warning-line' },
  UNKNOWN: { label: 'Licence non consultable', classes: 'bg-canvas text-ink-4 border-line' }
};

@Component({
  selector: 'app-establishment-card',
  imports: [DatePipe, RouterLink, PermissionDirective],
  templateUrl: './establishment-card.component.html',
  styleUrl: './establishment-card.component.css'
})
export class EstablishmentCardComponent {
  protected readonly formatTypes = formatEstablishmentTypes;
  private readonly access = inject(WorkspaceAccessService);

  readonly establishment = input.required<Establishment>();
  /** `null` : statut inconnu (permission absente, erreur ou chargement). */
  readonly summary = input<LicenseSummary | null>(null);
  readonly licenseLoading = input(false);
  readonly deactivating = input(false);
  readonly registerLicense = output<{ establishment: Establishment; trigger: HTMLElement }>();
  readonly reactivating = input(false);
  readonly deactivate = output<Establishment>();
  readonly reactivate = output<Establishment>();

  protected readonly status = computed<LicenseSummaryStatus | 'UNKNOWN'>(() => this.summary()?.status ?? 'UNKNOWN');
  protected readonly statusView = computed(() => STATUS_VIEWS[this.status()]);
  protected readonly needsLicense = computed(() => this.status() === 'NONE');
  protected readonly canRegisterLicense = computed(() =>
    this.needsLicense() && this.access.hasAllPermissions(['can_license_assign', 'can_license_offer_read']));
  protected register(event: Event): void {
    this.registerLicense.emit({ establishment: this.establishment(), trigger: event.currentTarget as HTMLElement });
  }
}
