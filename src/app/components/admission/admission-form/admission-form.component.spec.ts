import { HttpErrorResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { admissionDetailFixture, admissionFixture } from '../../../testing/admission-fixture';
import { AdmissionFormComponent } from './admission-form.component';

describe('AdmissionFormComponent', () => {
  const api = jasmine.createSpyObj('AdmissionService', ['create', 'update']);
  async function create(existing = false) {
    api.create.calls.reset(); api.update.calls.reset();
    TestBed.configureTestingModule({ imports: [AdmissionFormComponent], providers: [provideZonelessChangeDetection(), { provide: AdmissionService, useValue: api }] });
    const fixture = TestBed.createComponent(AdmissionFormComponent);
    fixture.componentRef.setInput('establishmentId', 'school');
    if (existing) fixture.componentRef.setInput('request', admissionFixture());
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

  it('modifie la demande fournie', async () => {
    api.update.and.returnValue(of(admissionDetailFixture()));
    const fixture = await create(true);
    fixture.componentInstance['draft'].requestedLevel = ' CE2 ';
    fixture.componentInstance['save']();
    expect(api.update).toHaveBeenCalledOnceWith('r1', { childFirstName: 'Zoé', childLastName: 'Exemple', childDateOfBirth: '2018-04-02', requestedLevel: 'CE2', relationship: 'MOTHER', phone: '600000000', message: null });
  });

  it('explique une demande en double', async () => {
    api.update.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'DUPLICATE_REQUEST' } })));
    const fixture = await create(true);
    fixture.componentInstance['save']();
    expect(fixture.componentInstance['error']()).toContain('déjà en cours');
  });
});
