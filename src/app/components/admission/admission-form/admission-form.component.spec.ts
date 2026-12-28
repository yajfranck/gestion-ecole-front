import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { admissionDetailFixture, admissionFixture } from '../../../testing/admission-fixture';
import { Admission } from '../../../models/admission/admission.model';
import { AdmissionFormComponent } from './admission-form.component';

describe('AdmissionFormComponent', () => {
  const api = jasmine.createSpyObj('AdmissionService', ['create', 'update']);
  async function create(existing = false, changes: Partial<Admission> = {}, defaultPhone: string | null = null) {
    api.create.calls.reset(); api.update.calls.reset();
    TestBed.configureTestingModule({ imports: [AdmissionFormComponent], providers: [provideZonelessChangeDetection(), { provide: AdmissionService, useValue: api }] });
    const fixture = TestBed.createComponent(AdmissionFormComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    fixture.componentRef.setInput('classes', admissionDetailFixture().classes);
    fixture.componentRef.setInput('defaultPhone', defaultPhone);
    if (existing) fixture.componentRef.setInput('request', admissionFixture(changes));
    await fixture.whenStable();
    return fixture;
  }

  it('exige les champs obligatoires', async () => {
    const fixture = await create();
    fixture.componentInstance['save']();
    await fixture.whenStable();
    expect(api.create).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeTruthy();
  });

  it('propose le téléphone du compte pour une nouvelle demande seulement', async () => {
    const fixture = await create(false, {}, '+237 611');
    expect(fixture.componentInstance['draft'].phone).toBe('+237 611');
    TestBed.resetTestingModule();
    expect((await create(true, {}, '+237 611')).componentInstance['draft'].phone).toBe('600000000');
  });

  it('modifie la demande fournie', async () => {
    api.update.and.returnValue(of(admissionDetailFixture()));
    const fixture = await create(true);
    fixture.componentInstance['draft'].requestedClassId = 'ce2';
    fixture.componentInstance['save']();
    expect(api.update).toHaveBeenCalledOnceWith('r1', { childFirstName: 'Zoé', childLastName: 'Exemple', childDateOfBirth: '2018-04-02', requestedClassId: 'ce2', relationship: 'MOTHER', phone: '600000000', message: null });
  });

  it('propose les classes de l’école et redemande un choix absent de la liste', async () => {
    const fixture = await create(true, { requestedClassId: null, requestedLevel: 'Petite section' });
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('select[name="requestedClassId"]')!;
    expect([...select.options].map(option => option.textContent?.trim())).toEqual(['Choisir une classe', 'CE1', 'CE2 · Bilingue']);
    expect(fixture.nativeElement.textContent).toContain('Petite section');
    fixture.componentInstance['save']();
    expect(api.update).not.toHaveBeenCalled();
  });

  it('explique une demande en double', async () => {
    api.update.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'DUPLICATE_REQUEST' } })));
    const fixture = await create(true);
    fixture.componentInstance['save']();
    expect(fixture.componentInstance['error']()).toContain('déjà en cours');
  });
});
