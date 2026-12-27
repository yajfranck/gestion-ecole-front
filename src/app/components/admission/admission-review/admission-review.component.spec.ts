import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { admissionDetailFixture } from '../../../testing/admission-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { AdmissionReviewComponent } from './admission-review.component';

describe('AdmissionReviewComponent', () => {
  const api = jasmine.createSpyObj('AdmissionService', ['find', 'accept', 'reject']);
  async function create(permissions: string[]) {
    api.accept.calls.reset(); api.reject.calls.reset();
    api.find.and.returnValue(of(admissionDetailFixture({ status: 'SUBMITTED' }, true)));
    TestBed.configureTestingModule({ imports: [AdmissionReviewComponent], providers: [provideZonelessChangeDetection(), provideRouter([]), providePermissionFixture(permissions), { provide: AdmissionService, useValue: api }] });
    const fixture = TestBed.createComponent(AdmissionReviewComponent);
    fixture.componentRef.setInput('establishmentId', 'school'); fixture.componentRef.setInput('requestId', 'r1');
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, root, button: (text: string) => [...root.querySelectorAll('button')].find(item => item.textContent?.trim() === text) };
  }

  it('accepte après confirmation et annonce la suite', async () => {
    api.accept.and.returnValue(of(admissionDetailFixture({ status: 'INVITED', studentId: 'st' }, true)));
    const { fixture, root, button } = await create(['can_admission_review', 'can_student_create', 'can_student_read']);
    button('Accepter')!.click(); await fixture.whenStable();
    expect(api.accept).not.toHaveBeenCalled();
    button('Accepter et inviter')!.click(); await fixture.whenStable();
    expect(api.accept).toHaveBeenCalledOnceWith('school', 'r1');
    expect(root.textContent).toContain('Parent invité');
    expect(root.querySelector('a')?.getAttribute('href')).toBe('/establishments/school/students?studentId=st');
  });

  it('propose l’inscription dans la classe demandée une fois le parent rattaché', async () => {
    const { fixture, root } = await create(['can_admission_review', 'can_enrollment_create']);
    TestBed.inject(WorkspaceContextService).current.set({ establishmentId: 'school', establishmentName: 'École', academicYearId: 'year', academicYearName: '2026-2027' });
    fixture.componentInstance['detail'].set(admissionDetailFixture({ status: 'INVITED', studentId: 'st' }));
    await fixture.whenStable();
    expect(root.querySelector('a')).toBeNull();
    fixture.componentInstance['detail'].set(admissionDetailFixture({ status: 'JOINED', studentId: 'st' }));
    await fixture.whenStable();
    expect(root.querySelector('a')?.getAttribute('href')).toBe('/establishments/school/school-years/year/enrollments?studentId=st&classId=ce1');
  });

  it('exige un motif de refus', async () => {
    api.reject.and.returnValue(of(admissionDetailFixture({ status: 'REJECTED' })));
    const { fixture, button } = await create(['can_admission_review']);
    expect(button('Accepter')).toBeUndefined();
    button('Refuser')!.click(); await fixture.whenStable();
    expect(button('Refuser la demande')!.disabled).toBeTrue();
    fixture.componentInstance['message'] = 'Complet';
    fixture.componentInstance['confirm']();
    expect(api.reject).toHaveBeenCalledOnceWith('school', 'r1', 'Complet');
  });

  it('reste en lecture seule sans droit de décision', async () => {
    const { button } = await create(['can_admission_read']);
    expect(button('Refuser')).toBeUndefined();
  });
});
