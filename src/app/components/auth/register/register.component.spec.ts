import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  const api = jasmine.createSpyObj('AdmissionService', ['register']);
  async function submit() {
    TestBed.configureTestingModule({ imports: [RegisterComponent], providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: AdmissionService, useValue: api }] });
    const fixture = TestBed.createComponent(RegisterComponent);
    const component = fixture.componentInstance;
    component['firstName'] = ' Awa '; component['lastName'] = 'Exemple'; component['email'] = ' awa@example.test ';
    component['submit']();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('invite à ouvrir le lien reçu, sans dire si l’adresse est connue', async () => {
    api.register.and.returnValue(of(undefined));
    const root = await submit();
    expect(api.register).toHaveBeenCalledWith({ firstName: 'Awa', lastName: 'Exemple', email: 'awa@example.test' });
    expect(root.querySelector('[role="status"]')?.textContent).toContain('awa@example.test');
  });

  it('garde le formulaire quand le service limite les créations', async () => {
    api.register.and.returnValue(throwError(() => new HttpErrorResponse({ status: 429 })));
    const root = await submit();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Trop de comptes');
    expect(root.querySelector('form')).toBeTruthy();
  });
});
