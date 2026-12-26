import { Component, ElementRef, inject, signal } from '@angular/core';
import { LucideEye, LucideEyeOff } from '@lucide/angular';

/** Enveloppe un champ mot de passe et place dans le champ l'icône qui affiche ou masque la saisie. */
@Component({
  selector: 'app-password-field',
  imports: [LucideEye, LucideEyeOff],
  templateUrl: './password-field.component.html',
  styleUrl: './password-field.component.css'
})
export class PasswordFieldComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly visible = signal(false);

  protected toggle(): void {
    const input = this.host.nativeElement.querySelector('input');
    if (!input) return;
    this.visible.update((visible) => !visible);
    input.type = this.visible() ? 'text' : 'password';
  }
}
