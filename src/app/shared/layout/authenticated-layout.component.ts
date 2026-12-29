import { FEATURE_PERMISSIONS } from '../../core/feature-permissions';
import { PermissionDirective } from '../permission/permission.directive';
import { Component, ElementRef, Injector, afterNextRender, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { WorkspaceAccessService } from '../../core/workspace-access.service';
import { tokenClaims } from '../../core/auth-claims';
import { AuthService } from '../../core/auth.service';
import { WorkspaceContextService } from '../workspace-context.service';
import { PendingChangesService } from '../pending-changes.service';
import { EstablishmentNavComponent } from '../../components/establishment/establishment-nav/establishment-nav.component';
import { CommunicationIndicatorComponent, schoolInbox } from '../../components/communication/communication-indicator/communication-indicator.component';
import { PaymentChangeIndicatorComponent } from '../../components/tuition/payment-change-indicator/payment-change-indicator.component';
import { SubscriptionBannerComponent } from '../../components/subscription/subscription-banner/subscription-banner.component';
import { LicenseAccessService } from '../../core/license-access.service';
import { CommunicationSummaryService } from '../../service/communication-summary-service/communication-summary.service';
import { ToastService } from '../../service/toast-service/toast.service';
import { OfflineStore } from '../../core/offline-store';
import { ConfirmationDialogService } from '../confirmation-dialog/confirmation-dialog.service';
import { LanguageSwitchComponent } from '../language-switch/language-switch.component';
import { OfflineStatusComponent } from '../offline-status/offline-status.component';
import { AppLogoComponent } from '../app-logo/app-logo.component';

@Component({
  selector: 'app-authenticated-layout',
  imports: [AppLogoComponent, LanguageSwitchComponent, OfflineStatusComponent, PermissionDirective, RouterLink, RouterLinkActive, RouterOutlet, EstablishmentNavComponent, CommunicationIndicatorComponent, PaymentChangeIndicatorComponent, SubscriptionBannerComponent],
  templateUrl: './authenticated-layout.component.html',
  styleUrl: './authenticated-layout.component.css'
})
export class AuthenticatedLayoutComponent {
  protected readonly features = FEATURE_PERMISSIONS;
  protected readonly access = inject(WorkspaceAccessService);
  protected readonly licenseAccess = inject(LicenseAccessService);
  private readonly authService = inject(AuthService);
  private readonly workspaceContext = inject(WorkspaceContextService);
  private readonly pending = inject(PendingChangesService);
  /** Compte ouvert par l'école avec un numéro de téléphone : aucun mot de passe à changer. */
  protected readonly passwordless = computed(() => /^guardian-[^@]+$/.test(String(tokenClaims(this.authService.session()?.accessToken)['sub'] ?? '')));
  protected readonly workspace = this.workspaceContext.current;
  private readonly injector = inject(Injector);
  /* Tiroir de navigation : n'a d'effet que sous lg, où la barre latérale est hors écran. */
  protected readonly menuOpen = signal(false);
  private readonly menuCloseButton = viewChild<ElementRef<HTMLButtonElement>>('menuCloseButton');
  private readonly menuToggleButton = viewChild<ElementRef<HTMLButtonElement>>('menuToggleButton');

  private readonly communication = inject(CommunicationSummaryService);
  private readonly toast = inject(ToastService);
  private readonly offline = inject(OfflineStore);
  private readonly confirmation = inject(ConfirmationDialogService);
  /** L'icône Messages de l'en-tête suffit, sauf si elle ouvre la boîte d'une école ou n'est pas affichée. */
  protected readonly parentMessages = computed(() => this.access.has('can_guardian_read_children')
    && (!this.communication.allowed() || !!schoolInbox(this.access, this.workspace()?.establishmentId)));

  constructor() {
    // Refus posés par les intercepteurs : une notification, puis le signal est prêt pour le refus suivant.
    effect(() => {
      const message = this.access.notice();
      if (message) untracked(() => { this.toast.error(message); this.access.notice.set(null); });
    });
    effect(() => {
      const message = this.licenseAccess.notice();
      if (message) untracked(() => { this.toast.error(message); this.licenseAccess.notice.set(null); });
    });
  }

  protected toggleMenu(): void {
    if (this.menuOpen()) {
      this.closeMenu();
      return;
    }
    this.menuOpen.set(true);
    // Le tiroir reste `visibility: hidden` jusqu'au rendu : focaliser avant serait sans effet.
    afterNextRender(() => this.menuCloseButton()?.nativeElement.focus(), { injector: this.injector });
  }

  protected closeMenu(): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    afterNextRender(() => this.menuToggleButton()?.nativeElement.focus(), { injector: this.injector });
  }

  protected logout(): void {
    if (!this.pending.confirmLeave(() => this.logout())) return;
    const count = this.offline.saves().length;
    if (count) this.confirmation.confirm(`${count} saisie(s) ne sont pas encore envoyées. Elles restent sur cet appareil et partiront à votre prochaine connexion avec ce compte.`, () => this.leave(), 'Se déconnecter');
    else this.leave();
  }

  private leave(): void {
    this.workspaceContext.clear();
    this.authService.logout();
  }
}
