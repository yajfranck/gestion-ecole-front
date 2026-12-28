import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AcceptInvitationComponent } from './accept-invitation.component';

describe('AcceptInvitationComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [AcceptInvitationComponent],
    providers: [
      provideZonelessChangeDetection(),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { fragment: 'token=invite-token' } } }
    ]
  }));

  it('shows the password setup form when the invitation token is present', () => {
    const fixture = TestBed.createComponent(AcceptInvitationComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Activez votre compte');
    expect(fixture.nativeElement.querySelector('#invitation-password')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#invitation-password-confirm')).toBeTruthy();
    expect(fixture.nativeElement.textContent).not.toContain('absent ou invalide');
  });

  it('active un administrateur technique par sa propre route', () => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { fragment: 'token=admin-token', data: { invitationType: 'technical-admin' } } } });
    spyOn(window.history, 'replaceState');
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(AcceptInvitationComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Invitation administrateur technique');
    const component = fixture.componentInstance;
    component['password'] = component['confirmPassword'] = 'mot-de-passe-long';
    component['submit']();
    const request = TestBed.inject(HttpTestingController).expectOne(`${environment.apiUrl}/admin/technical-admins/invitations/accept`);
    expect(request.request.body).toEqual({ token: 'admin-token', password: 'mot-de-passe-long' });
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(navigate).toHaveBeenCalledOnceWith(['/login'], { queryParams: { invitationAccepted: true } });
  });

  describe('mot de passe oublié', () => {
    const url = `${environment.apiUrl}/password-resets/confirm`;
    function create(fragment: string | null = 'token=reset-token') {
      TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { fragment, data: { invitationType: 'password-reset' } } } });
      const replace = spyOn(window.history, 'replaceState');
      const fixture = TestBed.createComponent(AcceptInvitationComponent);
      fixture.detectChanges();
      const component = fixture.componentInstance;
      component['password'] = component['confirmPassword'] = 'mot-de-passe-long';
      return { fixture, component, replace, root: fixture.nativeElement as HTMLElement, http: TestBed.inject(HttpTestingController) };
    }

    it('retire le jeton de l’adresse, enregistre et revient à la connexion', () => {
      const { component, replace, root, http } = create();
      const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      expect(root.textContent).toContain('Choisissez un nouveau mot de passe');
      expect(replace.calls.mostRecent().args[2]).not.toContain('reset-token');
      component['submit']();
      const request = http.expectOne(url);
      expect(request.request.body).toEqual({ token: 'reset-token', password: 'mot-de-passe-long' });
      request.flush(null, { status: 204, statusText: 'No Content' });
      expect(navigate).toHaveBeenCalledOnceWith(['/login'], { queryParams: { passwordChanged: true } });
    });

    it('propose un nouveau lien s’il est refusé ou absent, pas pour un mot de passe invalide', () => {
      const { fixture, component, root, http } = create();
      for (const [status, offered] of [[400, false], [401, true]] as const) {
        component['submit']();
        http.expectOne(url).flush(null, { status, statusText: 'Refus' });
        fixture.detectChanges();
        expect(!!root.querySelector('a[href="/forgot-password"]')).toBe(offered);
      }
    });

    it('propose un nouveau lien sans jeton', () => {
      const { root } = create(null);
      expect(root.querySelector('form')).toBeNull();
      expect(root.querySelector('a[href="/forgot-password"]')).not.toBeNull();
    });

    it('applique les règles du mot de passe sans appeler le serveur', () => {
      const { component, http } = create();
      for (const password of ['court', 'é'.repeat(37)]) {
        component['password'] = component['confirmPassword'] = password;
        component['submit']();
        expect(component['errorMessage']()).toContain('12 caractères');
      }
      http.expectNone(url);
    });
  });
});
