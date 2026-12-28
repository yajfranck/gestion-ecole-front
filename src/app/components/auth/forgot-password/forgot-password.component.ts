import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth.service';
import { AppLogoComponent } from '../../../shared/app-logo/app-logo.component';
import { retryDelay } from '../../../shared/retry-delay';

/** Demande d'un lien de réinitialisation : la réponse ne dit jamais si le compte existe. */
@Component({
  selector: 'app-forgot-password',
  imports: [AppLogoComponent, FormsModule, RouterLink],
  templateUrl: './forgot-password.component.html',
  styleUrl: './forgot-password.component.css'
})
export class ForgotPasswordComponent {
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  protected email = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sent = signal(false);

  protected submit(): void {
    const email = this.email.trim();
    if (this.saving()) return;
    if (!email) { this.error.set('Saisissez votre adresse e-mail.'); return; }
    this.saving.set(true);
    this.error.set(null);
    this.auth.requestPasswordReset(email).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.sent.set(true); },
      error: (error: unknown) => { this.saving.set(false); this.error.set(this.message(error)); }
    });
  }

  private message(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) return 'Vérifiez votre adresse e-mail.';
      if (error.status === 429) return `Trop de demandes. Réessayez dans ${retryDelay(error)}.`;
      if (error.status === 503) return 'L’envoi des e-mails est momentanément indisponible. Réessayez dans un instant.';
      if (error.status === 0) return 'Le serveur est inaccessible. Vérifiez la connexion puis réessayez.';
    }
    return 'La demande n’a pas abouti. Réessayez.';
  }
}
