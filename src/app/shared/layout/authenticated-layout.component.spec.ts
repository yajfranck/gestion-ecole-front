import { withPermissionChecks } from '../../testing/permission-fixture';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ToastService } from '../../service/toast-service/toast.service';
import { AuthService } from '../../core/auth.service';
import { WorkspaceAccessService } from '../../core/workspace-access.service';
import { WorkspaceContextService } from '../workspace-context.service';
import { AuthenticatedLayoutComponent } from './authenticated-layout.component';
import { LicenseAccessService } from '../../core/license-access.service';

describe('AuthenticatedLayoutComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [AuthenticatedLayoutComponent],
    providers: [
      provideZonelessChangeDetection(),
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: AuthService, useValue: { session: signal(null), logout: jasmine.createSpy('logout') } },
      { provide: LicenseAccessService, useValue: { canRead: () => true, canUse: () => false, notice: () => null } },
      { provide: WorkspaceAccessService, useValue: withPermissionChecks({ has: (permission: string) => ['can_establishment_read', 'can_dashboard_read', 'can_employee_read_self', 'can_guardian_read_children'].includes(permission), hasPermission: (permission: string) => permission === 'can_establishment_read' }) }
    ]
  }));

  it('affiche la configuration dans la sidebar sans déplacer les autres rubriques', () => {
    const workspaceContext = TestBed.inject(WorkspaceContextService);
    workspaceContext.current.set({
      establishmentId: 'school-1',
      establishmentName: 'École Exemple',
      academicYearId: 'year-1',
      academicYearName: '2025-2026'
    });
    workspaceContext.academicYears.set([{
      id: 'year-1',
      establishmentId: 'school-1',
      name: '2025-2026',
      startsOn: '2025-09-01',
      endsOn: '2026-06-30',
      enabled: true
    }]);

    const fixture = TestBed.createComponent(AuthenticatedLayoutComponent);
    fixture.detectChanges();
    const sidebar = fixture.nativeElement.querySelector('aside') as HTMLElement;

    expect(sidebar.textContent).toContain('École Exemple');
    expect(sidebar.textContent).toContain('2025-2026');
    expect(sidebar.querySelector<HTMLAnchorElement>('a[href="/establishments/school-1"]')?.textContent).toBe('Configuration');
    expect(sidebar.textContent).not.toContain('Licence plateforme');
    expect(sidebar.querySelector('a[href$="/license"]')).toBeNull();
    expect(sidebar.textContent).not.toContain('Personnel');
    expect(sidebar.textContent).not.toContain('Postes');
    expect(sidebar.textContent).not.toContain('Rôles');
    expect(sidebar.textContent).not.toContain('Permissions');
    expect(sidebar.textContent).not.toContain('Classes');
    expect(sidebar.textContent).not.toContain('Élèves');
    expect(sidebar.textContent).not.toContain('Inscriptions');
    expect(sidebar.textContent).not.toContain('Finances');
    const header = fixture.nativeElement.querySelector('header') as HTMLElement;
    expect(header.querySelectorAll('app-establishment-nav').length).toBe(1);
    expect(header.textContent).not.toContain('École Exemple');
    const headerWithoutNavigation = header.cloneNode(true) as HTMLElement;
    headerWithoutNavigation.querySelector('app-establishment-nav')?.remove();
    expect(headerWithoutNavigation.textContent).not.toContain('2025-2026');
    expect(header.querySelector('button[aria-label="Se déconnecter"]')).toBeTruthy();
  });

  it('masque la configuration sans établissement sélectionné', () => {
    const fixture = TestBed.createComponent(AuthenticatedLayoutComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('aside').textContent).not.toContain('Configuration');
    expect(fixture.nativeElement.querySelector('app-establishment-nav')).toBeNull();
  });

  it('actualise le lien de configuration lors du changement d’établissement', () => {
    const context = TestBed.inject(WorkspaceContextService);
    context.current.set({ establishmentId: 'school-1', establishmentName: 'École 1', academicYearId: null, academicYearName: null });
    const fixture = TestBed.createComponent(AuthenticatedLayoutComponent);
    fixture.detectChanges();

    context.current.set({ establishmentId: 'school-2', establishmentName: 'École 2', academicYearId: null, academicYearName: null });
    fixture.detectChanges();

    const sidebar = fixture.nativeElement.querySelector('aside') as HTMLElement;
    expect(sidebar.querySelector('a[href="/establishments/school-1"]')).toBeNull();
    expect(sidebar.querySelector<HTMLAnchorElement>('a[href="/establishments/school-2"]')?.textContent).toBe('Configuration');
  });

  describe('tiroir de navigation mobile', () => {
    function mount() {
      const fixture = TestBed.createComponent(AuthenticatedLayoutComponent);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      return {
        fixture,
        root,
        sidebar: root.querySelector('aside') as HTMLElement,
        toggle: root.querySelector('button[aria-controls="app-sidebar"]') as HTMLButtonElement,
        close: () => root.querySelector('button[aria-label="Fermer le menu"]') as HTMLButtonElement,
        overlay: () => root.querySelector('.menu-overlay')
      };
    }

    it('garde le tiroir fermé au premier rendu', () => {
      const { sidebar, toggle, overlay } = mount();

      expect(toggle).toBeTruthy();
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(toggle.getAttribute('aria-label')).toBe('Ouvrir le menu');
      expect(sidebar.id).toBe('app-sidebar');
      expect(sidebar.classList).not.toContain('is-open');
      expect(overlay()).toBeNull();
    });

    it('ouvre le tiroir et donne le focus au bouton de fermeture', async () => {
      const { fixture, sidebar, toggle, close, overlay } = mount();

      toggle.click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(toggle.getAttribute('aria-expanded')).toBe('true');
      expect(toggle.getAttribute('aria-label')).toBe('Fermer le menu');
      expect(sidebar.classList).toContain('is-open');
      expect(overlay()).toBeTruthy();
      expect(document.activeElement).toBe(close());
    });

    it('referme le tiroir au clic sur un lien de navigation', async () => {
      // Le lien navigue réellement : sans route déclarée, le routeur rejetterait l'URL.
      TestBed.inject(Router).resetConfig([{ path: 'establishments', children: [] }]);
      const { fixture, sidebar, toggle, root } = mount();
      toggle.click();
      fixture.detectChanges();
      await fixture.whenStable();

      (root.querySelector('a[href="/establishments"]') as HTMLAnchorElement).click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(sidebar.classList).not.toContain('is-open');
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(toggle);
    });

    it('referme le tiroir au clic sur le voile et à la touche Échap', async () => {
      const { fixture, sidebar, toggle, overlay, root } = mount();
      toggle.click();
      fixture.detectChanges();
      await fixture.whenStable();

      (overlay() as HTMLElement).click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(sidebar.classList).not.toContain('is-open');
      expect(overlay()).toBeNull();

      toggle.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(sidebar.classList).toContain('is-open');

      (root.firstElementChild as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();
      await fixture.whenStable();

      expect(sidebar.classList).not.toContain('is-open');
      expect(document.activeElement).toBe(toggle);
    });

    it('bascule le tiroir avec le même bouton', async () => {
      const { fixture, sidebar, toggle } = mount();

      toggle.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(sidebar.classList).toContain('is-open');

      toggle.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(sidebar.classList).not.toContain('is-open');
    });
  });

  describe('menus sans doublon', () => {
    async function mount(permissions: string[], options: { platform?: string[]; schools?: Record<string, string[]> } = {}) {
      const has = (permission: string) => permissions.includes(permission);
      const hasPlatformPermission = (permission: string) => !!options.platform?.includes(permission);
      TestBed.overrideProvider(WorkspaceAccessService, { useValue: { ...withPermissionChecks({ has, hasPermission: has }), hasPlatformPermission,
        allowsPlatform: (rule: unknown) => typeof rule === 'string' && hasPlatformPermission(rule),
        establishmentPermissions: () => options.schools ?? {}, notice: signal<string | null>(null) } });
      TestBed.inject(WorkspaceContextService).current.set({ establishmentId: 'school-1', establishmentName: 'École', academicYearId: null, academicYearName: null });
      const openYear = { id: 'year-1', establishmentId: 'school-1', name: 'year-1', startsOn: '2025-09-01', endsOn: '2026-06-30', enabled: true };
      TestBed.inject(WorkspaceContextService).academicYears.set([openYear]);
      TestBed.inject(WorkspaceContextService).selectAcademicYear(openYear);
      const fixture = TestBed.createComponent(AuthenticatedLayoutComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      const root = fixture.nativeElement as HTMLElement;
      const hrefs = (selector: string) => [...root.querySelectorAll(`${selector} a`)].map((link) => link.getAttribute('href'));
      return { fixture, sidebar: hrefs('aside'), all: hrefs(':scope') };
    }
    const year = '/establishments/school-1/school-years/year-1';

    it('propose une seule fois présences et finances à l’école, sans menu Inscriptions', async () => {
      const { sidebar, all } = await mount(['can_academic_year_read', 'can_enrollment_read', 'can_enrollment_create', 'can_student_read', 'can_school_class_read',
        'can_attendance_read', 'can_attendance_write', 'can_tuition_read', 'can_permission_read']);
      for (const path of ['attendance', 'finance']) expect(all.filter((href) => href === `${year}/${path}`)).withContext(path).toHaveSize(1);
      expect(all).not.toContain(`${year}/enrollments`);
      expect(sidebar.some((href) => href?.startsWith(year))).toBeFalse();
      expect(all).toContain('/establishments/school-1/team/permissions');
      expect(all).not.toContain('/platform/permissions');
    });

    it('réserve le catalogue des permissions à la plateforme', async () => {
      const { sidebar } = await mount(['can_permission_read'], { platform: ['can_permission_read'] });
      expect(sidebar).toContain('/platform/permissions');
    });

    it('laisse un seul accès aux annonces et aux messages du parent', async () => {
      const { all } = await mount(['can_guardian_read_children', 'can_communication_read_self']);
      expect(all.filter((href) => href === '/announcements')).toHaveSize(1);
      expect(all.filter((href) => href === '/parent/messages')).toHaveSize(1);
    });

    it('garde les messages du parent quand il est aussi membre du personnel', async () => {
      const staff = await mount(['can_guardian_read_children', 'can_communication_read_self', 'can_conversation_read'], { schools: { 'school-1': ['can_conversation_read'] } });
      expect(staff.sidebar).toContain('/parent/messages');
    });

    it('garde les messages du parent sans cloche', async () => {
      expect((await mount(['can_guardian_read_children'])).sidebar).toContain('/parent/messages');
    });

    it('notifie chaque refus de droits, même identique au précédent', async () => {
      const { fixture } = await mount([]);
      const access = TestBed.inject(WorkspaceAccessService);
      const toast = TestBed.inject(ToastService);
      for (let attempt = 0; attempt < 2; attempt++) {
        access.notice.set('Accès refusé.');
        await fixture.whenStable();
        expect(toast.notifications().map((item) => item.message)).toEqual(['Accès refusé.']);
        expect(access.notice()).toBeNull();
        toast.clear();
      }
      expect(fixture.nativeElement.querySelector('main [role="alert"]')).toBeNull();
    });
  });
});
