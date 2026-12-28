import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { admissionDetailFixture } from '../../../testing/admission-fixture';
import { pageOf } from '../../../testing/page-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { SchoolSearchComponent } from './school-search.component';

describe('SchoolSearchComponent', () => {
  it('filtre par type côté serveur, montre les pièces puis ouvre la demande créée', async () => {
    const school = { id: 'school', name: 'École Exemple', city: 'Douala', types: ['LYCEE'] };
    const api = jasmine.createSpyObj('AdmissionService', ['schools', 'school', 'create']);
    api.schools.and.returnValue(of(pageOf([school])));
    api.school.and.returnValue(of({ school, file: admissionDetailFixture().file, classes: admissionDetailFixture().classes, guardianPhone: '+237 611' }));
    TestBed.configureTestingModule({ imports: [SchoolSearchComponent], providers: [provideZonelessChangeDetection(), provideRouter([]), providePermissionFixture(['can_guardian_admission_read', 'can_guardian_admission_write']), { provide: AdmissionService, useValue: api }] });
    const fixture = TestBed.createComponent(SchoolSearchComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Lycée · Douala');
    fixture.componentInstance['type'].set('LYCEE');
    await fixture.whenStable();
    expect(api.schools).toHaveBeenCalledWith('LYCEE', '', 0);
    root.querySelector<HTMLButtonElement>('li button')!.click();
    await fixture.whenStable();
    expect(root.querySelector('dialog')?.textContent).toContain('Acte de naissance');
    expect(root.querySelector<HTMLInputElement>('input[name="phone"]')?.value).toBe('+237 611');
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.componentInstance['created'](admissionDetailFixture());
    expect(navigate).toHaveBeenCalledOnceWith(['/parent/admissions', 'r1']);
  });
});
