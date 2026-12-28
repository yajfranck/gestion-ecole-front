import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { TechnicalAdminService } from '../../../service/technical-admin-service/technical-admin.service';
import { TechnicalAdminFormComponent } from './technical-admin-form.component';

describe('TechnicalAdminFormComponent', () => {
  const api = jasmine.createSpyObj('TechnicalAdminService', ['invite']);

  async function create() {
    api.invite.calls.reset();
    TestBed.configureTestingModule({ imports: [TechnicalAdminFormComponent], providers: [provideZonelessChangeDetection(), { provide: TechnicalAdminService, useValue: api }] });
    const fixture = TestBed.createComponent(TechnicalAdminFormComponent);
    const saved: (string | null)[] = [];
    fixture.componentInstance.saved.subscribe(value => saved.push(value));
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const fill = (name: string, value: string) => {
      const input = root.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const submit = async () => { root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click(); await fixture.whenStable(); };
    return { root, saved, fill, submit, fillAll: () => { fill('lastName', ' Ndiaye '); fill('firstName', 'Awa Marie'); fill('email', 'awa@example.org'); } };
  }

  it('envoie nom, prénoms et adresse une seule fois', async () => {
    const { saved, fillAll, submit } = await create();
    const response = new Subject<{ email: string }>();
    api.invite.and.returnValue(response);
    fillAll();
    await submit();
    await submit();
    expect(api.invite).toHaveBeenCalledOnceWith({ firstName: 'Awa Marie', lastName: 'Ndiaye', email: 'awa@example.org' });
    response.next({ email: 'awa@example.org' });
    expect(saved).toEqual(['awa@example.org']);
  });

  it('n’envoie rien tant que la saisie est incomplète', async () => {
    const { root, fill, submit } = await create();
    api.invite.and.returnValue(of({}));
    fill('lastName', '   ');
    fill('email', 'adresse');
    await submit();
    expect(api.invite).not.toHaveBeenCalled();
    expect(root.querySelectorAll('.form-field-error').length).toBe(3);
  });

  it('explique une adresse déjà utilisée et conserve la saisie', async () => {
    const { root, saved, fillAll, submit } = await create();
    api.invite.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'EMAIL_ALREADY_USED' } })));
    fillAll();
    await submit();
    expect(root.textContent).toContain('déjà utilisée');
    expect(root.querySelector<HTMLInputElement>('input[name="email"]')!.value).toBe('awa@example.org');
    expect(saved).toEqual([]);
  });

  it('considère la fiche créée quand seul l’e-mail a échoué', async () => {
    const { saved, fillAll, submit } = await create();
    api.invite.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503, error: { code: 'INVITATION_NOT_SENT' } })));
    fillAll();
    await submit();
    expect(saved).toEqual([null]);
  });
});
