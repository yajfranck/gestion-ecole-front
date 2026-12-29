import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { PhoneAccess } from '../../../models/phone-access/phone-access.model';
import { PhoneAccessService, phoneAccessError } from '../../../service/phone-access-service/phone-access.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { ConfirmationDialogService } from '../../../shared/confirmation-dialog/confirmation-dialog.service';

/** Numéro qui permet au parent de se connecter par SMS. */
@Component({
  selector: 'app-guardian-phone-access',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './guardian-phone-access.component.html'
})
export class GuardianPhoneAccessComponent {
  private readonly phones = inject(PhoneAccessService);
  private readonly toast = inject(ToastService);
  private readonly confirmation = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly access = signal<PhoneAccess | null>(null);
  protected readonly loadError = signal(false);
  protected readonly busy = signal(false);
  protected readonly codeRequested = signal(false);
  protected readonly error = signal<string | null>(null);
  protected phone = '';
  protected code = '';

  constructor() { this.load(); }

  protected load(): void {
    this.loadError.set(false);
    this.phones.get().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: access => this.access.set(access), error: () => this.loadError.set(true) });
  }

  protected requestCode(): void {
    const phone = this.phone.trim();
    if (!phone || this.busy()) return;
    this.start();
    this.phones.requestLinkCode(phone).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.busy.set(false); this.code = ''; this.codeRequested.set(true); },
      error: (error: unknown) => this.fail(error)
    });
  }

  protected confirm(): void {
    const code = this.code.replace(/\s/g, '');
    if (!code || this.busy()) return;
    this.start();
    this.phones.confirm(this.phone.trim(), code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: access => {
        this.busy.set(false); this.access.set(access); this.codeRequested.set(false); this.phone = '';
        this.toast.success('Vous pouvez maintenant vous connecter avec ce numéro.');
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  protected remove(): void {
    this.confirmation.confirm('Retirer ce numéro ? Vous vous connecterez uniquement avec votre mot de passe.', () => {
      if (this.busy()) return;
      this.start();
      this.phones.remove().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.busy.set(false); this.access.update(access => access && { ...access, phone: null }); this.toast.success('Le numéro a été retiré.'); },
        error: (error: unknown) => this.fail(error)
      });
    }, 'Retirer le numéro');
  }

  protected changePhone(): void { this.codeRequested.set(false); this.error.set(null); }
  private start(): void { this.busy.set(true); this.error.set(null); }
  private fail(error: unknown): void { this.busy.set(false); this.error.set(phoneAccessError(error)); }
}
