import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { GuardianContactEditorComponent } from './guardian-contact-editor.component';
import { GuardianService } from '../../../service/guardian-service/guardian.service';
import { ToastService } from '../../../service/toast-service/toast.service';

describe('GuardianContactEditorComponent', () => {
  const guardian = { id: 'guardian', firstName: 'Jean', lastName: 'Test', email: 'jean@example.org', phone: '111', relationship: 'UNCLE' as const };

  function mount(api: jasmine.SpyObj<GuardianService>) {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: GuardianService, useValue: api }] });
    const fixture = TestBed.createComponent(GuardianContactEditorComponent);
    for (const [key, value] of Object.entries({ establishmentId: 'school', studentId: 'student', guardian })) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return fixture;
  }

  const fill = (fixture: ReturnType<typeof mount>, name: string, value: string) => {
    const field = fixture.nativeElement.querySelector(`[name=${name}]`) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  };
  const submit = (fixture: ReturnType<typeof mount>) => { fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit')); fixture.detectChanges(); };

  it('n’envoie que les champs modifiés, identité comprise', async () => {
    const api = jasmine.createSpyObj<GuardianService>('GuardianService', ['updateGuardian']);
    api.updateGuardian.and.returnValue(of({ ...guardian, phone: '222', lastName: 'Modèle' }));
    const fixture = mount(api);
    await fixture.whenStable();

    fill(fixture, 'phone', '222');
    fill(fixture, 'guardianLastName', 'Modèle');
    submit(fixture);

    expect(api.updateGuardian).toHaveBeenCalledWith('school', 'student', 'guardian', { lastName: 'Modèle', phone: '222' });
    expect(TestBed.inject(ToastService).notifications().at(-1)?.message).toContain('fiche du tuteur a été enregistrée');
  });

  it('efface le téléphone par une chaîne vide et n’appelle pas le serveur sans modification', async () => {
    const api = jasmine.createSpyObj<GuardianService>('GuardianService', ['updateGuardian']);
    api.updateGuardian.and.returnValue(of({ ...guardian, phone: null }));
    const fixture = mount(api);
    await fixture.whenStable();

    submit(fixture);
    expect(api.updateGuardian).not.toHaveBeenCalled();

    fill(fixture, 'phone', '');
    submit(fixture);
    expect(api.updateGuardian).toHaveBeenCalledWith('school', 'student', 'guardian', { phone: '' });
  });

  it('refuse d’effacer l’e-mail sans appeler le serveur', async () => {
    const api = jasmine.createSpyObj<GuardianService>('GuardianService', ['updateGuardian']);
    const fixture = mount(api);
    await fixture.whenStable();

    fill(fixture, 'guardianEmail', '');
    submit(fixture);

    expect(api.updateGuardian).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('elle ne peut pas être effacée');
  });

  it('affiche la cause exacte d’un refus 409', async () => {
    const api = jasmine.createSpyObj<GuardianService>('GuardianService', ['updateGuardian']);
    api.updateGuardian.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'GUARDIAN_EMAIL_IN_USE' } })));
    const fixture = mount(api);
    await fixture.whenStable();

    fill(fixture, 'guardianEmail', 'autre@example.org');
    submit(fixture);

    expect(fixture.nativeElement.textContent).toContain('Cette adresse appartient à un autre tuteur ou compte.');
  });

  it('garde la modification enregistrée quand seul l’e-mail n’est pas parti', async () => {
    const api = jasmine.createSpyObj<GuardianService>('GuardianService', ['updateGuardian']);
    api.updateGuardian.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503, error: { code: 'INVITATION_NOT_SENT' } })));
    const fixture = mount(api);
    await fixture.whenStable();
    const updated = jasmine.createSpy('updated'); fixture.componentInstance.updated.subscribe(updated);
    fill(fixture, 'guardianEmail', 'nouveau@example.org');
    submit(fixture);
    expect(updated).toHaveBeenCalledOnceWith({ ...guardian, email: 'nouveau@example.org' });
    expect(TestBed.inject(ToastService).notifications().at(-1)?.message).toContain('Renvoyez l’invitation');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });
});
