import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { retryDelay } from '../../../shared/retry-delay';
import { AppLogoComponent } from '../../../shared/app-logo/app-logo.component';

/** De 8 à 15 chiffres, indicatif et séparateurs courants acceptés : même règle que le serveur. */
const PHONE = /^\+?(?:[ ().-]*[0-9]){8,15}$/;

/** Création d'un compte parent : le mot de passe est choisi depuis le lien reçu par e-mail. */
@Component({
  selector: 'app-register',
  imports: [AppLogoComponent, FormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: './register.component.css'
})
export class RegisterComponent {
  private readonly api = inject(AdmissionService);
  private readonly destroyRef = inject(DestroyRef);
  protected firstName = '';
  protected lastName = '';
  protected email = '';
  protected phone = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sentTo = signal<string | null>(null);

  protected submit(): void {
    const request = { firstName: this.firstName.trim(), lastName: this.lastName.trim(), email: this.email.trim(), phone: this.phone.trim() };
    if (this.saving() || !request.firstName || !request.lastName || !request.email || !request.phone) return;
    if (!PHONE.test(request.phone)) { this.error.set('Vérifiez votre numéro de téléphone : il doit contenir de 8 à 15 chiffres.'); return; }
    this.saving.set(true);
    this.error.set(null);
    this.api.register(request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.sentTo.set(request.email); },
      error: (error: unknown) => { this.saving.set(false); this.error.set(this.message(error)); }
    });
  }

  private message(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 429) return `Trop de comptes sont en cours de création. Réessayez dans ${retryDelay(error)}.`;
    const status = error instanceof HttpErrorResponse ? error.status : -1;
    if (status === 400) return 'Vérifiez votre nom, votre adresse e-mail et votre téléphone.';
    if (status === 503) return 'L’e-mail n’a pas pu être envoyé. Réessayez dans un instant.';
    return 'La création du compte n’a pas abouti. Réessayez.';
  }
}
