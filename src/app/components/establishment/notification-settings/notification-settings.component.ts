import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NotificationSettings, NotificationSettingsRequest } from '../../../models/notification-settings/notification-settings.model';
import { NotificationSettingsService } from '../../../service/notification-settings-service/notification-settings.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { apiError } from '../../../shared/api-error';

/** SMS envoyés aux parents : désactivés par défaut, car facturés à l'envoi. */
@Component({
  selector: 'app-notification-settings',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notification-settings.component.html'
})
export class NotificationSettingsComponent {
  readonly establishmentId = input.required<string>();
  readonly editable = input(false);
  private readonly api = inject(NotificationSettingsService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly settings = signal<NotificationSettings | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected form: NotificationSettingsRequest = { smsAbsence: false, smsPaymentReminder: false, smsReportCard: false, monthlySmsLimit: 0 };

  constructor() { effect(() => { if (this.establishmentId()) untracked(() => this.load()); }); }

  protected load(): void {
    this.error.set(null);
    this.api.get(this.establishmentId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: settings => this.show(settings), error: (error: unknown) => this.error.set(apiError(error)) });
  }

  protected save(): void {
    if (this.saving() || !this.editable()) return;
    const { monthlySmsLimit } = this.form;
    if (!Number.isInteger(monthlySmsLimit) || monthlySmsLimit < 0 || monthlySmsLimit > 100000) { this.error.set('La limite mensuelle est un nombre entier de 0 à 100 000.'); return; }
    this.saving.set(true); this.error.set(null);
    this.api.save(this.establishmentId(), { ...this.form }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settings => { this.saving.set(false); this.show(settings); this.toast.success('Réglages des SMS enregistrés.'); },
      error: (error: unknown) => { this.saving.set(false); this.error.set(apiError(error)); }
    });
  }

  private show(settings: NotificationSettings): void {
    const { smsAbsence, smsPaymentReminder, smsReportCard, monthlySmsLimit } = settings;
    this.form = { smsAbsence, smsPaymentReminder, smsReportCard, monthlySmsLimit };
    this.settings.set(settings);
  }
}
