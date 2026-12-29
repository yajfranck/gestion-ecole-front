import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth.service';
import { homePath, requestedPath } from '../../../core/home-path';
import { PhoneAccessService, phoneAccessError } from '../../../service/phone-access-service/phone-access.service';
import { AppLogoComponent } from '../../../shared/app-logo/app-logo.component';

@Component({
  selector: 'app-phone-login',
  imports: [AppLogoComponent, FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './phone-login.component.html'
})
export class PhoneLoginComponent {
  private readonly auth = inject(AuthService);
  private readonly phones = inject(PhoneAccessService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  protected phone = '';
  protected code = '';
  protected readonly codeRequested = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected requestCode(): void {
    const phone = this.phone.trim();
    if (!phone || this.busy()) return;
    this.start();
    this.phones.requestLoginCode(phone).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.busy.set(false); this.code = ''; this.codeRequested.set(true); },
      error: (error: unknown) => this.fail(error)
    });
  }

  protected signIn(): void {
    const code = this.code.replace(/\s/g, '');
    if (!code || this.busy()) return;
    this.start();
    this.auth.loginWithPhone(this.phone.trim(), code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        void this.router.navigateByUrl(requestedPath(this.route.snapshot.queryParamMap.get('returnUrl')) ?? homePath(this.auth.session()));
      },
      error: (error: unknown) => this.fail(error)
    });
  }

  protected changePhone(): void { this.codeRequested.set(false); this.error.set(null); }
  private start(): void { this.busy.set(true); this.error.set(null); }
  private fail(error: unknown): void { this.busy.set(false); this.error.set(phoneAccessError(error)); }
}
