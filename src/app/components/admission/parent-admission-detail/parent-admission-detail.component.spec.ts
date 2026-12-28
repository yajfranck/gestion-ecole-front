import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../core/auth.service';
import { AdmissionDetail } from '../../../models/admission/admission.model';
import { AdmissionService } from '../../../service/admission-service/admission.service';
import { ToastService } from '../../../service/toast-service/toast.service';
import { admissionDetailFixture, requiredFeeFixture } from '../../../testing/admission-fixture';
import { ParentAdmissionDetailComponent } from './parent-admission-detail.component';

describe('ParentAdmissionDetailComponent', () => {
  const api = jasmine.createSpyObj('AdmissionService', ['findMine', 'upload', 'submit', 'acceptInvitation']);
  const auth = jasmine.createSpyObj('AuthService', ['refreshSession']);

  async function create(detail: AdmissionDetail) {
    for (const spy of Object.values(api) as jasmine.Spy[]) spy.calls.reset();
    auth.refreshSession.calls.reset();
    api.findMine.and.returnValue(of(detail));
    TestBed.configureTestingModule({ imports: [ParentAdmissionDetailComponent], providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: AdmissionService, useValue: api },
      { provide: AuthService, useValue: auth }, { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ requestId: 'r1' })) } }] });
    const fixture = TestBed.createComponent(ParentAdmissionDetailComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, component: fixture.componentInstance, root, button: (text: string) => [...root.querySelectorAll('button')].find(item => item.textContent?.trim() === text) };
  }

  it('bloque l’envoi tant qu’une pièce obligatoire manque', async () => {
    const { button, root } = await create(admissionDetailFixture());
    expect(button('Envoyer à l’école')?.disabled).toBeTrue();
    expect(root.textContent).toContain('1 pièce obligatoire manque');
  });

  it('demande une classe de l’école avant l’envoi', async () => {
    const { button, root } = await create(admissionDetailFixture({ requestedClassId: null }, true));
    expect(button('Envoyer à l’école')?.disabled).toBeTrue();
    expect(root.textContent).toContain('Choisissez une classe de l’école');
  });

  it('annonce le frais à régler avant l’invitation', async () => {
    const { root, button } = await create({ ...admissionDetailFixture({ status: 'AWAITING_PAYMENT' }), requiredFees: [requiredFeeFixture()] });
    expect(root.textContent?.replace(/\s/g, ' ')).toContain('10 000 FCFA');
    expect(button('Accepter l’invitation')).toBeUndefined();
  });

  it('envoie le dossier complet', async () => {
    api.submit.and.returnValue(of(admissionDetailFixture({ status: 'SUBMITTED' }, true)));
    const { button } = await create(admissionDetailFixture({}, true));
    button('Envoyer à l’école')!.click();
    expect(api.submit).toHaveBeenCalledOnceWith('r1');
    expect(api.findMine).toHaveBeenCalledTimes(2);
  });

  it('refuse un format non accepté avant tout envoi', async () => {
    const { component } = await create(admissionDetailFixture());
    const error = spyOn(TestBed.inject(ToastService), 'error');
    component['upload']({ id: 'birth', label: 'Acte', instructions: null, required: true }, { files: [new File(['x'], 'acte.exe')], value: '' } as unknown as HTMLInputElement);
    expect(api.upload).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
  });

  it('actualise les droits après l’acceptation de l’invitation', async () => {
    api.acceptInvitation.and.returnValue(of(admissionDetailFixture({ status: 'JOINED' })));
    auth.refreshSession.and.returnValue(of({}));
    const { button } = await create(admissionDetailFixture({ status: 'INVITED' }, true));
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    expect(button('Retirer la demande')).toBeUndefined();
    button('Accepter l’invitation')!.click();
    expect(auth.refreshSession).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledOnceWith(['/parent/children']);
  });
});
