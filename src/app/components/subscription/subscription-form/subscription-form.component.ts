import { Component, computed, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { WorkspaceAccessService } from '../../../core/workspace-access.service';
import { Establishment } from '../../../models/establishment/establishment.model';
import { LicenseOffer } from '../../../models/license/license.model';
import { BILLING_PERIOD_LABELS, BillingPeriod, Subscription } from '../../../models/subscription/subscription.model';
import { EstablishmentService } from '../../../service/establishment-service/establishment.service';
import { LicenseService } from '../../../service/license-service/license.service';
import { SubscriptionService } from '../../../service/subscription-service/subscription.service';
import { apiError } from '../../../shared/api-error';
import { localDateKey } from '../../../shared/date-range';
import { CURRENCY_OPTIONS, currencyUnit, validTuitionAmount } from '../../../shared/tuition';

/** Souscription d'une école à une offre du logiciel. */
@Component({
  selector: 'app-subscription-form',
  imports: [FormsModule],
  templateUrl: './subscription-form.component.html',
  styleUrl: './subscription-form.component.css'
})
export class SubscriptionFormComponent {
  private readonly api = inject(SubscriptionService);
  private readonly establishmentsApi = inject(EstablishmentService);
  private readonly licenses = inject(LicenseService);
  private readonly access = inject(WorkspaceAccessService);
  private readonly destroyRef = inject(DestroyRef);
  readonly created = output<Subscription>();
  readonly cancelled = output<void>();
  readonly busyChange = output<boolean>();
  protected readonly establishments = signal<Establishment[]>([]);
  protected readonly offers = signal<LicenseOffer[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly currencies = CURRENCY_OPTIONS;
  protected readonly periods = Object.entries(BILLING_PERIOD_LABELS) as [BillingPeriod, string][];
  protected readonly currency = signal<string>(CURRENCY_OPTIONS[0].code);
  protected readonly unit = computed(() => currencyUnit(this.currency()));
  protected establishmentId = '';
  protected offerId = '';
  protected price: number | null = null;
  protected billingPeriod: BillingPeriod = 'MONTHLY';
  protected startsOn = localDateKey();
  protected trialEndsOn = '';
  // Aucune valeur contractuelle proposée : la plateforme saisit les délais convenus.
  protected graceDays: number | null = null;
  protected paymentTermDays: number | null = null;
  protected maxActiveStudents: number | null = null;
  protected maxStaff: number | null = null;
  protected maxCampuses: number | null = null;

  constructor() { this.load(); }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    forkJoin({ establishments: this.establishmentsApi.getAccessible(), offers: this.licenses.offers() }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ establishments, offers }) => {
        this.establishments.set(establishments.filter(item => item.enabled));
        this.offers.set(offers.filter(item => item.enabled));
        this.loading.set(false);
      },
      error: (error: unknown) => { this.loadError.set(apiError(error)); this.loading.set(false); }
    });
  }

  protected save(): void {
    if (this.saving() || !this.access.hasPlatformPermission('can_subscription_create')) return;
    const problem = this.problem();
    if (problem) { this.error.set(problem); return; }
    this.setSaving(true);
    this.error.set(null);
    this.api.create(this.establishmentId, {
      offerId: this.offerId, price: this.price!, currency: this.currency(), billingPeriod: this.billingPeriod,
      startsOn: this.startsOn, graceDays: this.graceDays!, paymentTermDays: this.paymentTermDays!,
      ...(this.trialEndsOn ? { trialEndsOn: this.trialEndsOn } : {}),
      ...(this.maxActiveStudents !== null ? { maxActiveStudents: this.maxActiveStudents } : {}),
      ...(this.maxStaff !== null ? { maxStaff: this.maxStaff } : {}),
      ...(this.maxCampuses !== null ? { maxCampuses: this.maxCampuses } : {})
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: subscription => { this.setSaving(false); this.created.emit(subscription); },
      error: (error: unknown) => {
        this.setSaving(false);
        this.error.set(apiError(error));
      }
    });
  }

  private problem(): string | null {
    if (!this.establishmentId || !this.offerId) return 'Choisissez une école et une offre.';
    if (this.price === null || !validTuitionAmount(this.price)) return 'Le prix doit être un montant positif.';
    if (!this.startsOn) return 'Renseignez la date de début.';
    if (this.trialEndsOn && this.trialEndsOn <= this.startsOn) return 'La fin de l’essai doit suivre la date de début.';
    const days = (value: number | null) => value !== null && Number.isInteger(value) && value >= 0 && value <= 365;
    if (!days(this.paymentTermDays) || !days(this.graceDays)) return 'Renseignez les délais en nombre de jours, de 0 à 365.';
    const limits = [this.maxActiveStudents, this.maxStaff, this.maxCampuses];
    return limits.every(value => value === null || (Number.isInteger(value) && value > 0)) ? null : 'Une limite doit être un nombre entier positif. Laissez vide pour illimité.';
  }

  private setSaving(value: boolean): void {
    this.saving.set(value);
    this.busyChange.emit(value);
  }
}
