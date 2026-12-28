import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  const api = jasmine.createSpyObj('AdmissionService', ['register']);
  async function submit(phone = ' +237 600 00 00 00 ') {
    api.register.calls.reset();
    TestBed.configureTestingModule({ imports: [RegisterComponent], providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: AdmissionService, useValue: api }] });
    const fixture = TestBed.createComponent(RegisterComponent);
    const component = fixture.componentInstance;
    component['firstName'] = ' Awa '; component['lastName'] = 'Exemple'; component['email'] = ' awa@example.test '; component['phone'] = phone;
    component['submit']();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('invite à ouvrir le lien reçu, sans dire si l’adresse est connue', async () => {
    api.register.and.returnValue(of(undefined));
    const root = await submit();
    expect(api.register).toHaveBeenCalledWith({ firstName: 'Awa', lastName: 'Exemple', email: 'awa@example.test', phone: '+237 600 00 00 00' });
    expect(root.querySelector('[role="status"]')?.textContent).toContain('awa@example.test');
  });

  it('refuse un téléphone incomplet sans appeler le serveur', async () => {
    const root = await submit('12 34');
    expect(api.register).not.toHaveBeenCalled();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('téléphone');
  });

  it('garde le formulaire quand le service limite les créations', async () => {
    api.register.and.returnValue(throwError(() => new HttpErrorResponse({ status: 429, headers: new HttpHeaders({ 'Retry-After': '1800' }) })));
    const root = await submit();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Réessayez dans 30 minutes');
    expect(root.querySelector('form')).toBeTruthy();
  });
});
