import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule, NgForm } from '@angular/forms';
import { TechnicalAdminService } from '../../../service/technical-admin-service/technical-admin.service';
import { apiError } from '../../../shared/api-error';
import { invitationNotSent } from '../../../shared/invitation-error';

/** Invite un administrateur technique ; il choisit son mot de passe depuis le lien reçu par e-mail. */
@Component({
  selector: 'app-technical-admin-form',
  imports: [FormsModule],
  templateUrl: './technical-admin-form.component.html',
  styleUrl: './technical-admin-form.component.css'
})
export class TechnicalAdminFormComponent {
  private readonly api = inject(TechnicalAdminService);
  private readonly destroyRef = inject(DestroyRef);
  /** Adresse à laquelle l'invitation est partie, ou `null` si la fiche est créée mais l'e-mail non envoyé. */
  readonly saved = output<string | null>();
  readonly cancelled = output<void>();
  readonly busyChange = output<boolean>();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected lastName = '';
  protected firstName = '';
  protected email = '';

  protected save(form: NgForm): void {
    const request = { firstName: this.firstName.trim(), lastName: this.lastName.trim(), email: this.email.trim() };
    if (this.saving() || form.invalid || !request.firstName || !request.lastName) return;
    this.setSaving(true);
    this.error.set(null);
    this.api.invite(request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: admin => { this.setSaving(false); this.saved.emit(admin.email); },
      error: (error: unknown) => {
        this.setSaving(false);
        if (invitationNotSent(error)) { this.saved.emit(null); return; }
        this.error.set(error instanceof HttpErrorResponse && error.status === 409
          ? 'Cette adresse e-mail est déjà utilisée par un compte ou un administrateur technique.' : apiError(error));
      }
    });
  }

  private setSaving(value: boolean): void {
    this.saving.set(value);
    this.busyChange.emit(value);
  }
}
