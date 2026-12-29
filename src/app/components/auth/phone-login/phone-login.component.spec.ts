import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { authInterceptor } from '../../../core/auth.interceptor';
import { AUTH_SESSION_STORAGE, AuthService } from '../../../core/auth.service';
import { PhoneLoginComponent } from './phone-login.component';

describe('PhoneLoginComponent', () => {
  const api = environment.apiUrl;
  async function setup() {
    TestBed.configureTestingModule({ imports: [PhoneLoginComponent], providers: [provideZonelessChangeDetection(), provideRouter([]),
      provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(), { provide: AUTH_SESSION_STORAGE, useValue: null }] });
    const fixture = TestBed.createComponent(PhoneLoginComponent);
    const root = fixture.nativeElement as HTMLElement;
    const send = async (name: string, value: string) => {
      await fixture.whenStable();
      const input = root.querySelector<HTMLInputElement>(`input[name=${name}]`)!;
      input.value = value; input.dispatchEvent(new Event('input'));
      root.querySelector('form')!.dispatchEvent(new Event('submit'));
    };
    return { fixture, root, send, http: TestBed.inject(HttpTestingController), navigate: spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true) };
  }

  it('demande un code puis ouvre l’espace parent', async () => {
    const { fixture, root, send, http, navigate } = await setup();
    await send('phone', ' 699112233 ');
    const code = http.expectOne(`${api}/login/phone/code`);
    expect(code.request.body).toEqual({ phone: '699112233' });
    code.flush(null, { status: 202, statusText: 'Accepted' });
    await fixture.whenStable();
    expect(root.textContent!.replace(/\s+/g, ' ')).toContain('Si le numéro 699112233 ouvre un compte parent');
    await send('code', '123 456');
    const login = http.expectOne(`${api}/login/phone`);
    expect(login.request.body).toEqual({ phone: '699112233', code: '123456' });
    const payload = btoa(JSON.stringify({ authorities: ['can_guardian_read_children'] }));
    login.flush({ accessToken: `h.${payload}.s`, tokenType: 'Bearer', expiresIn: 900, refreshToken: 'r', refreshExpiresIn: 1000 });
    expect(TestBed.inject(AuthService).session()?.refreshToken).toBe('r');
    expect(navigate).toHaveBeenCalledOnceWith('/parent/children');
    http.verify();
  });

  it('explique un code refusé sans tenter de renouveler une session', async () => {
    const { fixture, root, send, http, navigate } = await setup();
    await send('phone', '699112233');
    http.expectOne(`${api}/login/phone/code`).flush(null);
    await send('code', '000000');
    http.expectOne(`${api}/login/phone`).flush(null, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Code incorrect ou expiré');
    expect(navigate).not.toHaveBeenCalled();
    http.verify();
  });
});
