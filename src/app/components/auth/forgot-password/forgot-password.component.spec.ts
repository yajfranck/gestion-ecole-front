import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth.service';
import { ForgotPasswordComponent } from './forgot-password.component';

describe('ForgotPasswordComponent', () => {
  const auth = jasmine.createSpyObj('AuthService', ['requestPasswordReset']);
  async function submit(email = ' awa@example.test ') {
    auth.requestPasswordReset.calls.reset();
    TestBed.configureTestingModule({ imports: [ForgotPasswordComponent], providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: AuthService, useValue: auth }] });
    const fixture = TestBed.createComponent(ForgotPasswordComponent);
    fixture.componentInstance['email'] = email;
    fixture.componentInstance['submit']();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('affiche la même confirmation que le compte existe ou non', async () => {
    auth.requestPasswordReset.and.returnValue(of(undefined));
    const root = await submit();
    expect(auth.requestPasswordReset).toHaveBeenCalledOnceWith('awa@example.test');
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Si un compte existe pour cette adresse, un e-mail vient d’être envoyé.');
  });

  for (const [status, header, text] of [[400, null, 'Vérifiez votre adresse'], [429, '120', 'Réessayez dans 2 minutes'], [0, null, 'inaccessible'], [503, null, 'momentanément indisponible'], [500, null, 'n’a pas abouti']] as const) {
    it(`garde le formulaire après une erreur ${status}`, async () => {
      auth.requestPasswordReset.and.returnValue(throwError(() => new HttpErrorResponse({ status, headers: new HttpHeaders(header ? { 'Retry-After': header } : {}) })));
      const root = await submit();
      expect(root.querySelector('[role="alert"]')?.textContent).toContain(text);
      expect(root.querySelector('form')).toBeTruthy();
    });
  }

  it('n’appelle pas le serveur sans adresse', async () => {
    const root = await submit('  ');
    expect(auth.requestPasswordReset).not.toHaveBeenCalled();
    expect(root.querySelector('[role="alert"]')).toBeTruthy();
  });
});
