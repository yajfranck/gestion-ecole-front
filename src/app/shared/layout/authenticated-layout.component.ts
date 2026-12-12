import { FEATURE_PERMISSIONS } from '../../core/feature-permissions';
import { PermissionDirective } from '../permission/permission.directive';
import { Component, ElementRef, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { WorkspaceAccessService } from '../../core/workspace-access.service';
import { AuthService } from '../../core/auth.service';
import { WorkspaceContextService } from '../workspace-context.service';
import { PendingChangesService } from '../pending-changes.service';
import { EstablishmentNavComponent } from '../../components/establishment/establishment-nav/establishment-nav.component';
import { LicenseAccessService } from '../../core/license-access.service';

@Component({
  selector: 'app-authenticated-layout',
  imports: [PermissionDirective, RouterLink, RouterLinkActive, RouterOutlet, EstablishmentNavComponent],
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
  protected readonly workspace = this.workspaceContext.current;
  private readonly injector = inject(Injector);
  /* Tiroir de navigation : n'a d'effet que sous lg, où la barre latérale est hors écran. */
  protected readonly menuOpen = signal(false);
  private readonly menuCloseButton = viewChild<ElementRef<HTMLButtonElement>>('menuCloseButton');
  private readonly menuToggleButton = viewChild<ElementRef<HTMLButtonElement>>('menuToggleButton');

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
    this.workspaceContext.clear();
    this.authService.logout();
  }
}
