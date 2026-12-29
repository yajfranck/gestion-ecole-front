import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { GuardianPhoneAccessComponent } from './guardian-phone-access.component';

describe('GuardianPhoneAccessComponent', () => {
  const url = `${environment.apiUrl}/guardians/me/phone-access`;
  async function setup(access: object) {
    TestBed.configureTestingModule({ imports: [GuardianPhoneAccessComponent], providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(GuardianPhoneAccessComponent);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(url).flush(access);
    await fixture.whenStable();
    return { fixture, http, root: fixture.nativeElement as HTMLElement };
  }

  it('enregistre le numéro après vérification du code', async () => {
    const { fixture, http, root } = await setup({ phone: null, available: true, passwordless: false });
    const component = fixture.componentInstance as unknown as { phone: string; code: string; requestCode(): void; confirm(): void };
    component.phone = '699112233'; component.requestCode();
    http.expectOne(`${url}/code`).flush({ code: 'PHONE_IN_USE' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(root.textContent).toContain('ouvre déjà un autre compte');
    component.requestCode();
    http.expectOne(`${url}/code`).flush(null);
    await fixture.whenStable();
    component.code = '123456'; component.confirm();
    const confirm = http.expectOne(url);
    expect(confirm.request.method).toBe('PUT');
    confirm.flush({ phone: '+237699112233', available: true, passwordless: false });
    await fixture.whenStable();
    expect(root.textContent).toContain('+237699112233');
    http.verify();
  });

  it('ne propose pas de retirer le seul moyen de connexion', async () => {
    const { root } = await setup({ phone: '+237699112233', available: true, passwordless: true });
    expect(root.textContent).not.toContain('Retirer');
  });
});
