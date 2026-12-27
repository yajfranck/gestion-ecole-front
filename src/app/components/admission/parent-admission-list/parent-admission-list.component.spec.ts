import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { admissionFixture } from '../../../testing/admission-fixture';
import { pageOf } from '../../../testing/page-fixture';
import { ParentAdmissionListComponent } from './parent-admission-list.component';

describe('ParentAdmissionListComponent', () => {
  it('montre l’état de chaque demande et son lien', async () => {
    TestBed.configureTestingModule({ imports: [ParentAdmissionListComponent], providers: [provideZonelessChangeDetection(), provideRouter([]),
      { provide: AdmissionService, useValue: { listMine: () => of(pageOf([admissionFixture({ status: 'INVITED' })])) } }] });
    const fixture = TestBed.createComponent(ParentAdmissionListComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Invitation reçue');
    expect(root.querySelector('li a')?.getAttribute('href')).toBe('/parent/admissions/r1');
  });
});
