import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { admissionDetailFixture, requiredFeeFixture } from '../../../testing/admission-fixture';
import { providePermissionFixture } from '../../../testing/permission-fixture';
import { WorkspaceContextService } from '../../../shared/workspace-context.service';
import { AdmissionReviewComponent } from './admission-review.component';

describe('AdmissionReviewComponent', () => {
  const api = jasmine.createSpyObj('AdmissionService', ['find', 'accept', 'reject', 'sendInvitation', 'download']);
  async function create(permissions: string[]) {
    api.accept.calls.reset(); api.reject.calls.reset(); api.sendInvitation.calls.reset();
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
    button('Accepter la demande')!.click(); await fixture.whenStable();
    expect(api.accept).toHaveBeenCalledOnceWith('school', 'r1', true);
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
    const enroll = [...root.querySelectorAll('button')].find(item => item.textContent?.includes('Inscrire en'))!;
    enroll.click();
    expect(fixture.componentInstance['enrolling']()).toBe('year');
  });

  it('indique le frais attendu et mène à son encaissement ou à l’inscription', async () => {
    const { fixture, root, button } = await create(['can_admission_review', 'can_enrollment_create', 'can_payment_record', 'can_tuition_read', 'can_tuition_fee_type_read', 'can_student_read']);
    const show = async (fee = requiredFeeFixture()) => {
      fixture.componentInstance['detail'].set({ ...admissionDetailFixture({ status: 'AWAITING_PAYMENT', studentId: 'st' }), requiredFees: [fee] });
      await fixture.whenStable();
      return [...root.querySelectorAll('a')].map(item => item.getAttribute('href'));
    };
    expect(await show()).toContain('/establishments/school/school-years/year/finance?studentId=st&feeTypeId=pre&classId=ce1');
    expect(root.textContent?.replace(/\s/g, ' ')).toContain('Reste 10 000 FCFA');
    expect(button('Envoyer l’invitation')).toBeUndefined();
    await show(requiredFeeFixture({ enrollmentRequired: true }));
    button('Inscrire l’élève')!.click();
    expect(fixture.componentInstance['enrolling']()).toBe('year');
  });

  it('envoie l’invitation restée en attente alors que le frais est réglé', async () => {
    const { fixture, root, button } = await create(['can_admission_review']);
    fixture.componentInstance['detail'].set({ ...admissionDetailFixture({ status: 'AWAITING_PAYMENT', studentId: 'st' }), requiredFees: [requiredFeeFixture({ settled: true, balance: 0 })] });
    await fixture.whenStable();
    api.sendInvitation.and.returnValue(of(null));
    api.find.and.returnValue(of(admissionDetailFixture({ status: 'INVITED', studentId: 'st' })));
    button('Envoyer l’invitation')!.click(); await fixture.whenStable();
    expect(api.sendInvitation).toHaveBeenCalledOnceWith('school', 'r1', true);
    expect(root.textContent).toContain('Parent invité');
  });

  it('fait choisir entre l’encaissement et l’invitation immédiate quand un frais est dû', async () => {
    const { fixture, root, button } = await create(['can_admission_review', 'can_student_create', 'can_payment_record', 'can_tuition_read', 'can_tuition_fee_type_read', 'can_student_read']);
    const fees = [requiredFeeFixture()];
    fixture.componentInstance['detail'].set({ ...admissionDetailFixture({ status: 'SUBMITTED' }, true), requiredFees: fees });
    api.accept.and.returnValue(of({ ...admissionDetailFixture({ status: 'INVITED', studentId: 'st' }, true), requiredFees: fees }));
    button('Accepter')!.click(); await fixture.whenStable();
    expect(button('Accepter la demande')!.disabled).toBeTrue();
    expect(root.querySelector('a')).toBeNull();
    const choices = root.querySelectorAll<HTMLInputElement>('input[type=radio]');
    expect([...choices].some(item => item.checked)).toBeFalse();
    choices[1].click(); await fixture.whenStable();
    button('Accepter la demande')!.click(); await fixture.whenStable();
    expect(api.accept).toHaveBeenCalledOnceWith('school', 'r1', false);
    expect(root.textContent).toContain('pas encore encaissé');
    expect([...root.querySelectorAll('a')].map(item => item.getAttribute('href'))).toContain('/establishments/school/school-years/year/finance?studentId=st&feeTypeId=pre&classId=ce1');
  });

  it('peut inviter sans attendre un paiement déjà demandé', async () => {
    const { fixture, button } = await create(['can_admission_review']);
    fixture.componentInstance['detail'].set({ ...admissionDetailFixture({ status: 'AWAITING_PAYMENT', studentId: 'st' }), requiredFees: [requiredFeeFixture()] });
    await fixture.whenStable();
    api.sendInvitation.and.returnValue(of(null));
    button('Inviter sans attendre le paiement')!.click(); await fixture.whenStable();
    expect(api.sendInvitation).not.toHaveBeenCalled();
    button('Inviter le parent')!.click(); await fixture.whenStable();
    expect(api.sendInvitation).toHaveBeenCalledOnceWith('school', 'r1', false);
  });

  it('ouvre une pièce dans la visionneuse', async () => {
    api.download.and.returnValue(of(new Blob(['%PDF-1.7'])));
    const { fixture, root, button } = await create(['can_admission_read']);
    button('Voir')!.click(); await fixture.whenStable();
    expect(api.download).toHaveBeenCalledOnceWith('school', 'r1', 'd1');
    const viewer = root.querySelector('app-document-viewer')!;
    expect(viewer.textContent).toContain('acte.pdf');
    viewer.querySelector<HTMLButtonElement>('button[aria-label="Fermer la fenêtre"]')!.click(); await fixture.whenStable();
    expect(root.querySelector('app-document-viewer')).toBeNull();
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
