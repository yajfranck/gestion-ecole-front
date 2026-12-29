import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppLogoComponent } from '../../../shared/app-logo/app-logo.component';
import { takePaymentReturn } from '../../../shared/payment-return';

/** Retour depuis la page de l'opérateur. L'adresse ne prouve rien : seul le dossier de l'enfant donne l'état du paiement. */
@Component({
  selector: 'app-payment-return',
  imports: [AppLogoComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="min-h-screen bg-canvas px-5 py-10 text-ink sm:py-16">
      <section class="mx-auto w-full max-w-xl">
        <p class="inline-flex min-h-11 items-center gap-3 text-sm font-semibold text-ink-2"><app-logo class="size-10" />Gestion École</p>
        <div class="mt-8 rounded-xl border border-line bg-white p-6 sm:p-8">
          <h1 class="text-2xl font-semibold leading-tight text-ink">Retour du paiement</h1>
          <p class="mt-4 text-sm leading-6 text-ink-3">L’état du paiement s’affiche dans les frais de votre enfant. Le reçu y apparaît dès que l’opérateur confirme le versement.</p>
          <p class="mt-2 text-sm leading-6 text-ink-3">Si vous avez payé depuis l’application mobile, fermez cette page et revenez dans l’application.</p>
          <a class="btn btn-primary mt-6" [routerLink]="target.path" [queryParams]="target.query">Voir les frais de mon enfant</a>
        </div>
      </section>
    </main>`
})
export class PaymentReturnComponent {
  protected readonly target = this.read();

  private read(): { path: string; query: Record<string, string> } {
    const [path, query] = (takePaymentReturn() ?? '/parent/children').split('?');
    return { path, query: Object.fromEntries(new URLSearchParams(query)) };
  }
}
